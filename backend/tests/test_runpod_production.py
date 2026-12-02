"""Offline production gates. Never contact an LLM, GPU or website."""
import asyncio
from copy import deepcopy
from hashlib import sha256
import importlib.util
import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("production_preflight_test", ROOT / "deploy/runpod/preflight.py")
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)


@pytest.fixture
def release(tmp_path, monkeypatch):
    root, work = tmp_path / "distribution", tmp_path / "work"
    root.mkdir(); work.mkdir()
    names = ["runtime_registration.py", "gpu-src/gate3_bundle.json", "cpu-src/demo_bundle.json",
             "cpu-src/backend/app/style_release.json", "cpu-src/backend/app/photo_suitability.py",
             "cpu-src/candidate/worker-manifest.json", "cpu-src/candidate/worker/backend/app/makeup_contract.py",
             "gpu-src/backend/app/makeup_contract.py"]
    names += [f"cpu-src/fixture-{i}.py" for i in range(157 - len(names))]
    inventory = {}
    candidate = b"approved corrective fixture"
    for name in names:
        path = root / "registration.py" if name == "runtime_registration.py" else work / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(candidate if name.endswith('makeup_contract.py') else name.encode())
        inventory[name] = sha256(path.read_bytes()).hexdigest()
    manifest = {"schema": "makeup-corrective-worker-overlay-v1", "files": {
        "backend/app/makeup_contract.py": sha256(candidate).hexdigest()}}
    name = "cpu-src/candidate/worker-manifest.json"
    (work / name).write_text(json.dumps(manifest))
    inventory[name] = sha256((work / name).read_bytes()).hexdigest()
    value = {"schema": "beautycore-approved-kaggle-release-v1", "visual_acceptance": "CONFIRMED",
             "accepted_results_sha256": "1" * 64,
             "accepted_cases": [{"feature": "makeup", "style_id": str(i)} for i in range(16)],
             "runtime_files": inventory, "style_release": {"release_id": "fixture"}}
    def trust_fixture():
        # Explicitly substitute the identity of this synthetic 157-file release.
        # Real packaging/runtime always use the frozen owner-approved digest.
        monkeypatch.setattr(p, "APPROVED_RECEIPT_SHA256", sha256(json.dumps(value,
            sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode()).hexdigest())
        (root / "accepted-release.json").write_text(json.dumps(value))
    trust_fixture()
    return SimpleNamespace(root=root, work=work, approval=value, trust=trust_fixture)


def test_accepted_files_and_registrar_must_match_before_readiness(release):
    report = p.verify_release(release.work, release.root)
    assert report["files_verified"] == 157
    assert report["current_session_generation_tested"] is False
    (release.root / "registration.py").write_bytes(b"changed")
    with pytest.raises(ValueError, match="Accepted runtime file differs"):
        p.verify_release(release.work, release.root)


@pytest.mark.parametrize("name", ["../outside", "/outside", "cpu-src/../outside", "C:/outside", "cpu-src\\outside"])
def test_unsafe_release_paths_cannot_read_outside_stage(release, name):
    release.approval["runtime_files"][name] = "a" * 64
    release.trust()
    with pytest.raises(ValueError, match="Unsafe"):
        p.verify_release(release.work, release.root)


def test_missing_or_modified_cpu_file_fails(release):
    target = release.work / "cpu-src/backend/app/photo_suitability.py"
    target.unlink()
    with pytest.raises(ValueError, match="Accepted runtime file differs"):
        p.verify_release(release.work, release.root)


def test_incomplete_or_unaccepted_evidence_cannot_start(release):
    release.approval["visual_acceptance"] = "PROPOSED"
    (release.root / "accepted-release.json").write_text(json.dumps(release.approval))
    with pytest.raises(ValueError, match="receipt identity"):
        p.verify_release(release.work, release.root)


def test_configuration_is_explicit_and_does_not_echo_secrets():
    manifest = {"approved_release": "accepted-release.json", "consultation": {
        "provider": "gemini", "model": p.MODEL, "text_only": True}}
    env = {"AI_BACKEND_API_KEY": "b" * 32, "AI_REMOTE_API_KEY": "r" * 24, "GEMINI_API_KEY": "private"}
    p.validate_configuration(env, manifest)
    with pytest.raises(ValueError, match="CONSULTATION_GEMINI_MODEL"):
        p.validate_configuration(dict(env, CONSULTATION_GEMINI_MODEL="unreviewed-model"), manifest)
    with pytest.raises(ValueError) as error:
        p.validate_configuration(dict(env, GEMINI_API_KEY=" private "), manifest)
    assert "private" not in str(error.value).replace("private environment variable", "")
    with pytest.raises(ValueError):
        p.validate_configuration(env, {})


def lock(raw):
    return {"version": "2026.11.2", "url": "https://github.com/cloudflare/cloudflared/releases/download/2026.11.2/cloudflared-linux-amd64",
            "sha256": sha256(raw).hexdigest(), "bytes": len(raw)}


class Download:
    def __init__(self, raw): self.raw = raw
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, limit): return self.raw[:limit]


def test_tunnel_is_verified_and_cache_is_reused_without_network(tmp_path):
    raw = b"fixture executable, never run"
    download = Mock(return_value=Download(raw))
    path = p.ensure_tunnel_binary(tmp_path, lock(raw), download=download)
    assert path.read_bytes() == raw
    assert p.ensure_tunnel_binary(tmp_path, lock(raw), download=download) == path
    assert download.call_count == 1
    path.write_bytes(b"changed")
    with pytest.raises(ValueError, match="Cached tunnel"):
        p.ensure_tunnel_binary(tmp_path, lock(raw), download=download)
    assert download.call_count == 1


@pytest.mark.parametrize("raw", [b"changed", b"fixture executable, never runEXTRA"])
def test_wrong_tunnel_download_is_never_installed(tmp_path, raw):
    expected = lock(b"fixture executable, never run")
    with pytest.raises(ValueError, match="integrity"):
        p.ensure_tunnel_binary(tmp_path, expected, download=lambda *_args, **_kwargs: Download(raw))
    assert list(tmp_path.iterdir()) == []


def test_unknown_download_origin_is_refused_before_network(tmp_path):
    download = Mock()
    value = lock(b"abc");value["url"] = "https://example.com/file"
    with pytest.raises(ValueError, match="metadata"):
        p.ensure_tunnel_binary(tmp_path, value, download=download)
    download.assert_not_called()


def test_llm_preflight_checks_all_actual_catalogs_without_image_dispatch(tmp_path):
    from app.consultation.models import ConversationProposal
    approval = json.loads((ROOT / "deploy/runpod/accepted-release.json").read_bytes())
    (tmp_path / "accepted-release.json").write_text(json.dumps(approval))
    calls = []
    class Provider:
        async def turn(self, state, message, candidates):
            calls.append((state.primary_service, state.photo, {k: len(v) for k, v in candidates.items()}))
            return ConversationProposal(status="more_information", assistant_message="What finish do you like?")
    report = asyncio.run(p.probe_llm(tmp_path, tmp_path, provider=Provider()))
    assert [row[0] for row in calls] == list(p.FEATURES)
    assert all(row[1] is None and row[2] == {"hairstyle": 18, "makeup": 13, "nails": 8} for row in calls)
    assert report["image_generation_submitted"] is False
    assert report["website_registration"] is False


def test_llm_failure_stops_once_and_does_not_silently_use_deterministic(tmp_path):
    from app.consultation.gemini import ProviderFailure
    approval = json.loads((ROOT / "deploy/runpod/accepted-release.json").read_bytes())
    (tmp_path / "accepted-release.json").write_text(json.dumps(approval))
    calls = []
    class Provider:
        async def turn(self, state, *_):
            calls.append(state.primary_service)
            raise ProviderFailure("rate_limit")
    with pytest.raises(ProviderFailure):
        asyncio.run(p.probe_llm(tmp_path, tmp_path, provider=Provider()))
    assert calls == ["hairstyle"]


def test_staged_overlay_and_installed_runtime_are_separate_gates(release):
    import base64
    name = "gpu-src/gate3_bundle.json"
    raw = b"approved post-install source"
    release.approval["runtime_files"][name] = sha256(raw).hexdigest()
    release.trust()
    overlay = {name[8:]: {"data": base64.b64encode(raw).decode(), "sha256": sha256(raw).hexdigest()}}
    (release.work / "optimized-worker.json").write_text(json.dumps(overlay))
    with pytest.raises(ValueError, match="Accepted runtime file differs"):
        p.verify_release(release.work, release.root)
    report = p.verify_release(release.work, release.root, staged=True)
    assert report["pending_worker_overlay_files"] == 1
    assert report["worker_overlay_scope"] == "staged_payload"
    (release.work / name).write_bytes(raw)
    assert p.verify_release(release.work, release.root)["pending_worker_overlay_files"] == 0
    overlay[name[8:]]["data"] = base64.b64encode(b"changed").decode()
    (release.work / "optimized-worker.json").write_text(json.dumps(overlay))
    with pytest.raises(ValueError, match="overlay differs"):
        p.verify_release(release.work, release.root, staged=True)


def test_bundled_tunnel_avoids_runtime_download_and_refuses_tampering(tmp_path):
    raw = b"fixture executable, never run"
    bundled = tmp_path / "image-binary"
    bundled.write_bytes(raw)
    download = Mock()
    assert p.ensure_tunnel_binary(tmp_path, lock(raw), bundled=bundled, download=download) == bundled
    download.assert_not_called()
    bundled.write_bytes(b"tampered")
    with pytest.raises(ValueError, match="Bundled tunnel"):
        p.ensure_tunnel_binary(tmp_path, lock(raw), bundled=bundled, download=download)
    download.assert_not_called()


@pytest.mark.parametrize("change", ["results", "remove_file"])
def test_approval_identity_cannot_be_replaced_or_trimmed(release, change):
    if change == "results":
        release.approval["accepted_results_sha256"] = "2" * 64
    else:
        release.approval["runtime_files"].pop("cpu-src/fixture-0.py")
    (release.root / "accepted-release.json").write_text(json.dumps(release.approval))
    with pytest.raises(ValueError, match="receipt identity"):
        p.verify_release(release.work, release.root)


def test_missing_requested_bundle_never_falls_back_to_a_download(tmp_path):
    download = Mock()
    with pytest.raises(ValueError, match="Bundled tunnel"):
        p.ensure_tunnel_binary(tmp_path, lock(b"abc"), bundled=tmp_path / "missing", download=download)
    download.assert_not_called()


def test_photo_probe_runs_under_python_optimization(tmp_path):
    import subprocess, sys
    code = "import importlib.util,sys,types,json; "
    code += f"spec=importlib.util.spec_from_file_location('probe', {str(ROOT / 'deploy/runpod/preflight.py')!r}); "
    code += "p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p);calls=[]; "
    code += "m=types.ModuleType('app.photo_suitability');m.check_subject=lambda image,feature: calls.append(feature) or False; "
    code += "sys.modules['app.photo_suitability']=m; p.probe_photo('.'); print(json.dumps(calls))"
    result = subprocess.run([sys.executable, '-O', '-c', code], capture_output=True, text=True, check=True)
    assert json.loads(result.stdout) == ['hairstyle', 'makeup']
