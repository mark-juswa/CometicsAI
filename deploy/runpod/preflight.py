"""Production preflight. No hosting or image generation. LLM calls are explicit."""
import argparse
import base64
import asyncio
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sys
from urllib.request import urlopen
from uuid import uuid4

APPROVED_RECEIPT_SHA256 = "eae5f7709b99e3a270398baab5a17c909240fc7a8166e62d4688d3bcc02581c2"
MODEL = "gemini-3.5-flash-lite"
FEATURES = ("hairstyle", "makeup", "nails")


def digest(path):
    result = sha256()
    with Path(path).open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            result.update(block)
    return result.hexdigest()


def validate_approval(value):
    canonical = json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode()
    if sha256(canonical).hexdigest() != APPROVED_RECEIPT_SHA256:
        raise ValueError("Accepted receipt identity differs")
    cases = value.get("accepted_cases", [])
    if (value.get("schema") != "beautycore-approved-kaggle-release-v1"
            or value.get("visual_acceptance") != "CONFIRMED"
            or len(cases) != 16
            or len({(row.get("feature"), row.get("style_id")) for row in cases}) != 16
            or not re.fullmatch(r"[a-f0-9]{64}", value.get("accepted_results_sha256", ""))):
        raise ValueError("Missing accepted model release evidence")
    return value


def approval_record(root):
    return validate_approval(json.loads((Path(root) / "accepted-release.json").read_text()))


def installed_candidate_inventory(work, inventory):
    name = "cpu-src/candidate/worker-manifest.json"
    if name not in inventory:
        raise ValueError("Corrective overlay manifest is not approved")
    path = (work / name).resolve()
    if not path.is_relative_to(work) or digest(path) != inventory[name]:
        raise ValueError("Corrective overlay manifest changed")
    manifest = json.loads(path.read_text())
    if manifest.get("schema") != "makeup-corrective-worker-overlay-v1" or not isinstance(manifest.get("files"), dict):
        raise ValueError("Invalid corrective overlay manifest")
    effective = dict(inventory)
    for relative, expected in manifest["files"].items():
        source_name = "cpu-src/candidate/worker/" + relative
        target = (work / "gpu-src" / relative).resolve()
        source = (work / source_name).resolve()
        if (Path(relative).is_absolute() or ".." in Path(relative).parts or ":" in relative or "\\" in relative
                or not target.is_relative_to(work / "gpu-src") or not source.is_relative_to(work)
                or inventory.get(source_name) != expected or digest(source) != expected):
            raise ValueError("Corrective overlay payload is not approved")
        effective["gpu-src/" + relative] = expected
    return effective


def verify_release(work, root, *, staged=False):
    work, root = Path(work).resolve(), Path(root).resolve()
    approval = approval_record(root)
    inventory = approval.get("runtime_files", {})
    required = {"runtime_registration.py", "gpu-src/gate3_bundle.json", "cpu-src/demo_bundle.json",
                "cpu-src/backend/app/style_release.json", "cpu-src/backend/app/photo_suitability.py"}
    if not isinstance(inventory, dict) or not required.issubset(inventory):
        raise ValueError("Incomplete accepted runtime inventory")
    reference_count = len(inventory)
    if not staged:
        inventory = installed_candidate_inventory(work, inventory)
    overlays = json.loads((work / "optimized-worker.json").read_text()) if staged and (work / "optimized-worker.json").is_file() else {}
    overlay_count = 0
    for name, expected in inventory.items():
        if (not isinstance(name, str) or not name or Path(name).is_absolute()
                or ".." in Path(name).parts or ":" in name or "\\" in name
                or not isinstance(expected, str) or not re.fullmatch(r"[a-f0-9]{64}", expected)):
            raise ValueError("Unsafe accepted runtime inventory")
        if staged and name.startswith("gpu-src/") and name[8:] in overlays:
            row = overlays[name[8:]]
            raw = base64.b64decode(row["data"], validate=True)
            if row.get("sha256") != expected or sha256(raw).hexdigest() != expected:
                raise ValueError("Accepted worker overlay differs: " + name)
            overlay_count += 1
            continue
        if name == "runtime_registration.py":
            path = root / "registration.py"
        else:
            path = (work / name).resolve()
            if not path.is_relative_to(work):
                raise ValueError("Unsafe accepted runtime path")
        if not path.is_file() or digest(path) != expected:
            raise ValueError("Accepted runtime file differs: " + name)
    return {"files_verified": len(inventory), "approved_reference_files": reference_count, "accepted_results_sha256": approval["accepted_results_sha256"],
            "release_id": approval["style_release"]["release_id"],
            "model_output_acceptance": "reused", "current_session_generation_tested": False,
            "worker_overlay_scope": "staged_payload" if staged else "installed_files",
            "pending_worker_overlay_files": overlay_count}


def validate_configuration(env, manifest):
    expected = manifest.get("consultation", {})
    if expected != {"provider": "gemini", "model": MODEL, "text_only": True}:
        raise ValueError("Production consultation configuration missing or changed")
    for key, target in (("CONSULTATION_PROVIDER", "gemini"), ("CONSULTATION_GEMINI_MODEL", MODEL)):
        if env.get(key, target).strip() != target:
            raise ValueError("Production release configuration differs: " + key)
    for key, minimum in (("AI_BACKEND_API_KEY", 32), ("AI_REMOTE_API_KEY", 24), ("GEMINI_API_KEY", 1)):
        value = env.get(key, "")
        if not isinstance(value, str) or len(value.strip()) < minimum or value != value.strip():
            raise ValueError("Configure private environment variable: " + key)
    if manifest.get("approved_release") != "accepted-release.json":
        raise ValueError("Production approval is not bound to this distribution")


def ensure_tunnel_binary(workspace, lock, *, download=urlopen, bundled=None):
    version, expected, size = lock["version"], lock["sha256"], lock["bytes"]
    if (not re.fullmatch(r"[0-9]{4}\.[0-9]{1,2}\.[0-9]+", version)
            or not re.fullmatch(r"[a-f0-9]{64}", expected)
            or not isinstance(size, int) or not 0 < size < 100 * 1024 * 1024
            or lock["url"] != f"https://github.com/cloudflare/cloudflared/releases/download/{version}/cloudflared-linux-amd64"):
        raise ValueError("Invalid pinned tunnel metadata")
    if bundled is not None:
        path = Path(bundled)
        if path.is_symlink() or not path.is_file() or digest(path) != expected:
            raise ValueError("Bundled tunnel binary differs from pinned release")
        return path
    path = Path(workspace) / ("cloudflared-" + version)
    if path.exists():
        if path.is_symlink() or not path.is_file() or digest(path) != expected:
            raise ValueError("Cached tunnel binary differs from pinned release")
        path.chmod(0o700)
        return path
    temporary = path.with_name(path.name + "." + uuid4().hex + ".download")
    # Read only the pinned release and refuse extra bytes before execution.
    with download(lock["url"], timeout=90) as response:
        raw = response.read(size + 1)
    if len(raw) != size or sha256(raw).hexdigest() != expected:
        raise ValueError("Tunnel download integrity failed")
    with temporary.open("xb") as output:
        output.write(raw)
    temporary.chmod(0o700)
    temporary.replace(path)
    return path


def probe_photo(work):
    sys.path.insert(0, str(Path(work).resolve() / "cpu-src/backend"))
    from PIL import Image
    from app.photo_suitability import check_subject
    blank = Image.new("RGB", (512, 512))
    for feature in ("hairstyle", "makeup"):
        usable = check_subject(blank, feature)
        if usable:
            raise ValueError("Blank photo must be rejected")
    return {"face_detector_loaded": True, "blank_portraits_rejected": True, "image_generation_submitted": False}


async def probe_llm(work, root, services=FEATURES, *, provider=None):
    work = Path(work).resolve()
    sys.path.insert(0, str(work / "cpu-src/backend"))
    from app.consultation.gemini import GeminiProvider
    from app.consultation.metadata import SERVICES, STYLE_TAGS
    from app.consultation.models import CatalogResponse, CatalogStyle, ConsultationState
    from app.consultation.recommend import validate_recommendations
    approval = approval_record(root)
    catalog = approval["catalog"]
    styles = {}
    for feature in FEATURES:
        ids = list(catalog["model_styles"][feature])
        if feature == "nails":
            ids += catalog["renderer_styles"]
        styles[feature] = [CatalogStyle(feature=feature, style_id=style_id,
            name=style_id.replace("_", " "), description="Supported production catalog style.",
            status="available", tags=STYLE_TAGS[feature][style_id],
            nail_path=("renderer" if style_id in catalog["renderer_styles"] else "model") if feature == "nails" else None)
            for style_id in ids]
    active = CatalogResponse(services=list(SERVICES.values()), styles=styles)
    client = provider or GeminiProvider(model=MODEL)
    rows = []
    for feature in services:
        if feature not in FEATURES:
            raise ValueError("Unknown consultation service")
        now = datetime.now(timezone.utc)
        state = ConsultationState(id=uuid4(), primary_service=feature, created_at=now,
            updated_at=now, expires_at=now + timedelta(minutes=10))
        result = await client.turn(state, "Help me choose a style. Ask one question about my preferences.", styles)
        if result.recommendations is not None:
            validate_recommendations(result.recommendations.model_dump(), state, active, styles)
        rows.append({"service": feature, "status": "PASS", "response": result.status})
    return {"provider": "gemini", "model": MODEL, "text_only": True, "services": rows,
            "image_generation_submitted": False, "website_registration": False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("verify-release", "photo", "llm"))
    parser.add_argument("--work", required=True, type=Path)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parent)
    parser.add_argument("--staged", action="store_true", help="Check queued approved overlays before the GPU applies them")
    parser.add_argument("--service", choices=("all",) + FEATURES, default="all")
    args = parser.parse_args()
    report = verify_release(args.work, args.root, staged=args.staged)
    if args.mode == "photo":
        report["photo"] = probe_photo(args.work)
    if args.mode == "llm":
        services = FEATURES if args.service == "all" else (args.service,)
        report["consultation"] = asyncio.run(probe_llm(args.work, args.root, services))
    print(json.dumps(report))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # Never print provider exceptions, inputs, keys or response content.
        print(json.dumps({"status": "FAILED", "error_type": type(error).__name__,
                          "category": getattr(error, "category", "preflight_failed")}))
        sys.exit(1)
