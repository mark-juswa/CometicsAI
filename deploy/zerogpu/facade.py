"""Independent CPU API with the existing BeautyCore consultation and job contracts."""
import base64
import asyncio
import hashlib
import json
import os
import re
import warnings
from io import BytesIO
from typing import Annotated

import httpx
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel

from app.consultation.api import build_router
from app.consultation.store import ConsultationStore
from app.demo_gateway import create_gateway
from app.hair_profiles import active_hair_styles, expected_contract, STYLE_IDS
from app.makeup_contract import PROMPTS
from app.makeup_styles import MAKEUP_STYLE_BY_ID
from app.nails.contract import MODEL_STYLES
from app.nails.styles import active_nail_styles
from app.photo_suitability import ensure_photo_subject
from app.registry import styles_by_id
from app.styles import REGISTRY

SPACE = "https://cosmes-beautycore-zerogpu-studio.hf.space"
RELEASE = "styles-20261106-01"
BASE_REVISION = "a3b4f4849157f664bdbc776fd7453c2783562f4d"
ADAPTER_HASH = {
    "train001": "7e3991f8a4e502573d3e82e9ac34c89fdf3f0b66fb337abb026a5b4c9ad080ff",
    "train002": "59d527217a68139bc2aaa4eedbfcd2d5789ef115f8ecb924410eea24a952939b",
    "makeup": "991a1037cc892c1a62e1a731be577ed1aec2f331d9568b4586ff3829a4ee32c3",
    "nails": "5bff16c67e0014c78a6d938813347685f914f8a608d76407b10f5b54b7a0eb1f",
}
MAX_UPLOAD = 8 * 1024 * 1024
MAX_RESULT = 20 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 16_777_216
QUOTA_MESSAGE = "Free GPU quota is exhausted. Please try again when it resets."
FAILURE_MESSAGE = "ZeroGPU could not complete the preview. Please try again later."


class Style(BaseModel):
    id: str
    name: str
    description: str
    status: str


class GeneratedImage(BaseModel):
    data_url: str
    content_type: str
    width: int
    height: int


class GenerateResponse(BaseModel):
    status: str
    generator: str
    style: Style
    image: GeneratedImage
    metadata: dict


def style_row(style, status=None):
    return Style(id=style.id, name=style.name, description=style.description,
                 status=status or style.status)


CATALOG = {
    "hairstyle": [style_row(style) for style in active_hair_styles()],
    "makeup": [style_row(MAKEUP_STYLE_BY_ID[key], "trained_preset") for key in PROMPTS],
    "nails": [style_row(style, "available") for style in active_nail_styles()],
}
assert tuple(len(CATALOG[key]) for key in CATALOG) == (18, 13, 8)


def expected_adapter(feature, style):
    if feature == "hairstyle":
        return (expected_contract(style)["adapter_id"] if style in STYLE_IDS
                else styles_by_id(REGISTRY)[style]["adapter_id"])
    if feature == "makeup":
        return "makeup"
    return "nails" if style in MODEL_STYLES else None


async def validated_image(upload: UploadFile):
    formats = {"JPEG": "image/jpeg", "PNG": "image/png"}
    if upload.content_type not in formats.values():
        raise HTTPException(415, "Please upload a JPG or PNG image.")
    raw = await upload.read(MAX_UPLOAD + 1)
    if not raw:
        raise HTTPException(400, "The image file is empty.")
    if len(raw) > MAX_UPLOAD:
        raise HTTPException(413, "Image must be 8 MB or smaller.")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(raw)) as source:
                if formats.get(source.format) != upload.content_type:
                    raise HTTPException(415, "The image type does not match the file.")
                if not all(64 <= side <= 4096 for side in source.size):
                    raise HTTPException(422, "Image width and height must each be between 64 and 4096 pixels.")
                source.load()
                return ImageOps.exif_transpose(source).convert("RGB")
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombWarning, Image.DecompressionBombError):
        raise HTTPException(400, "The uploaded file is not a readable image.") from None


async def bounded_content(response, maximum):
    if not response.is_success:
        raise HTTPException(503, FAILURE_MESSAGE)
    chunks = bytearray()
    async for chunk in response.aiter_bytes():
        chunks.extend(chunk)
        if len(chunks) > maximum:
            raise HTTPException(502, FAILURE_MESSAGE)
    return bytes(chunks)


async def read_json(client, method, path, maximum=8192, **kwargs):
    async with client.stream(method, SPACE + path, **kwargs) as response:
        return json.loads(await bounded_content(response, maximum))


async def result_event(client, endpoint, event_id):
    async with client.stream("GET", SPACE + endpoint + "/" + event_id) as response:
        if not response.is_success or not response.headers.get("content-type", "").startswith("text/event-stream"):
            raise HTTPException(503, FAILURE_MESSAGE)
        event, lines, size = "", [], 0
        async for line in response.aiter_lines():
            if line.startswith("event:"):
                event = line[6:].strip()
            elif line.startswith("data:"):
                size += len(line)
                if size > 65536:
                    raise HTTPException(502, FAILURE_MESSAGE)
                lines.append(line[5:].lstrip())
            elif not line:
                data = "\n".join(lines)
                if event == "error":
                    if re.search(r"quota|GPU time|exceeded.*GPU", data, re.I):
                        raise HTTPException(429, QUOTA_MESSAGE)
                    raise HTTPException(502, FAILURE_MESSAGE)
                if event == "complete":
                    return json.loads(data)
                event, lines, size = "", [], 0
    raise HTTPException(502, FAILURE_MESSAGE)


async def generate_space(photo, feature, style):
    token = os.getenv("HF_TOKEN", "").strip()
    if not token:
        raise HTTPException(503, "ZeroGPU is not configured.")
    # Preserve aspect ratio and bound temporary CPU memory for the free facade.
    photo.thumbnail((1536, 1536), Image.Resampling.LANCZOS)
    buffer = BytesIO()
    photo.save(buffer, format="PNG")
    if buffer.tell() > MAX_UPLOAD:
        raise HTTPException(413, "Image must be 8 MB or smaller.")
    adapter = expected_adapter(feature, style)
    endpoint = "/gradio_api/call/" + ("generate_style" if adapter else "render_nail_style")
    try:
        async with asyncio.timeout(480), httpx.AsyncClient(
            headers={"Authorization": "Bearer " + token}, follow_redirects=False,
            timeout=httpx.Timeout(480, connect=30, write=60, pool=30),
        ) as client:
            paths = await read_json(client, "POST", "/gradio_api/upload",
                                    files={"files": ("photo.png", buffer.getvalue(), "image/png")})
            if (not isinstance(paths, list) or len(paths) != 1
                    or not isinstance(paths[0], str) or not re.fullmatch(r"/tmp/gradio/[a-f0-9]{64}/photo\.png", paths[0])):
                raise ValueError("Unexpected upload path")
            accepted = await read_json(client, "POST", endpoint, json={"data": [
                {"path": paths[0], "meta": {"_type": "gradio.FileData"}},
                f"{feature}/{style}" if adapter else style,
            ]})
            event = accepted.get("event_id")
            if not isinstance(event, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{16,100}", event):
                raise ValueError("Unexpected job ID")
            file, report = await result_event(client, endpoint, event)
            path = file.get("path")
            if (not isinstance(path, str) or not re.fullmatch(r"/tmp/gradio/[a-f0-9]{64}/image\.png", path)
                    or report.get("status") != "completed" or report.get("feature") != feature
                    or report.get("style_id") != style or report.get("release_id") != RELEASE
                    or report.get("base_model_revision") != BASE_REVISION
                    or (adapter and (report.get("adapter_id") != adapter or report.get("adapter_sha256") != ADAPTER_HASH[adapter]
                                     or not isinstance(report.get("adapter_tensors_verified_at_startup"), int)
                                     or report["adapter_tensors_verified_at_startup"] <= 0))):
                raise ValueError("Unexpected inference provenance")
            async with client.stream("GET", SPACE + "/gradio_api/file=" + path) as response:
                png = await bounded_content(response, MAX_RESULT)
            with Image.open(BytesIO(png), formats=["PNG"]) as output:
                if output.size != (report["width"], report["height"]) or not all(64 <= side <= 1536 for side in output.size):
                    raise ValueError("Invalid result dimensions")
                if feature != "nails" and output.size != (512, 512):
                    raise ValueError("Invalid portrait dimensions")
                if hashlib.sha256(output.convert("RGB").tobytes()).hexdigest() != report["output_rgb_sha256"]:
                    raise ValueError("Output integrity check failed")
            return png, report
    except HTTPException:
        raise
    except (httpx.HTTPError, TimeoutError, ValueError, KeyError, TypeError, AttributeError, OSError):
        raise HTTPException(502, FAILURE_MESSAGE) from None


async def dispatch(feature, image, style_id):
    style = next((row for row in CATALOG.get(feature, []) if row.id == style_id), None)
    if style is None:
        raise HTTPException(400, "Please choose a valid style.")
    photo = await validated_image(image)
    await ensure_photo_subject(photo, feature)
    png, report = await generate_space(photo, feature, style_id)
    return GenerateResponse(
        status="completed", generator="zerogpu", style=style,
        image=GeneratedImage(content_type="image/png", width=report["width"], height=report["height"],
                             data_url="data:image/png;base64," + base64.b64encode(png).decode("ascii")),
        metadata=report,
    )


def loader(feature):
    async def load():
        return CATALOG[feature]
    return load


inner = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)


@inner.get("/features")
async def features():
    return [{"id": feature, "name": feature, "description": "BeautyCore style previews"} for feature in CATALOG]


@inner.get("/features/{feature}/styles")
async def styles(feature: str):
    if feature not in CATALOG:
        raise HTTPException(404, "Feature not found.")
    return CATALOG[feature]


@inner.post("/features/{feature}/generate")
async def generate(feature: str, image: Annotated[UploadFile, File()], style_id: Annotated[str, Form()]):
    return await dispatch(feature, image, style_id)


inner.include_router(build_router(lambda: {feature: loader(feature) for feature in CATALOG},
                                 validated_image, store=ConsultationStore(max_sessions=3), dispatch=dispatch))

app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)


@app.get("/healthz")
async def health():
    return {"status": "ok", "provider": "zerogpu", "configured": bool(os.getenv("HF_TOKEN") and os.getenv("GEMINI_API_KEY"))}


app.mount("/", create_gateway(inner, os.environ["ZEROGPU_FACADE_KEY"], max_jobs=2))
