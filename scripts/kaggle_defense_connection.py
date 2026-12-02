"""Connect an owner-approved Kaggle release without submitting image generation."""
from hashlib import sha256
import importlib.util
import json
import re
import os
from pathlib import Path
import subprocess
import sys
from urllib.request import HTTPRedirectHandler, Request, build_opener


def _digest(path):
    result = sha256()
    with Path(path).open('rb') as source:
        for block in iter(lambda: source.read(1024 * 1024), b''):
            result.update(block)
    return result.hexdigest()


digest = _digest

APPROVED_RECEIPT_SHA256 = 'eae5f7709b99e3a270398baab5a17c909240fc7a8166e62d4688d3bcc02581c2'

def validate_approval(value):
    canonical = json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=True).encode()
    if sha256(canonical).hexdigest() != APPROVED_RECEIPT_SHA256:
        raise ValueError('Accepted receipt identity differs')
    cases = value.get('accepted_cases', [])
    if value.get('schema') != 'beautycore-approved-kaggle-release-v1' or value.get('visual_acceptance') != 'CONFIRMED' or len(cases) != 16 or (len({(row.get('feature'), row.get('style_id')) for row in cases}) != 16) or (not re.fullmatch('[a-f0-9]{64}', value.get('accepted_results_sha256', ''))):
        raise ValueError('Missing accepted model release evidence')
    return value

def installed_candidate_inventory(work, inventory):
    name = 'cpu-src/candidate/worker-manifest.json'
    if name not in inventory:
        raise ValueError('Corrective overlay manifest is not approved')
    path = (work / name).resolve()
    if not path.is_relative_to(work) or digest(path) != inventory[name]:
        raise ValueError('Corrective overlay manifest changed')
    manifest = json.loads(path.read_text())
    if manifest.get('schema') != 'makeup-corrective-worker-overlay-v1' or not isinstance(manifest.get('files'), dict):
        raise ValueError('Invalid corrective overlay manifest')
    effective = dict(inventory)
    for relative, expected in manifest['files'].items():
        source_name = 'cpu-src/candidate/worker/' + relative
        target = (work / 'gpu-src' / relative).resolve()
        source = (work / source_name).resolve()
        if Path(relative).is_absolute() or '..' in Path(relative).parts or ':' in relative or ('\\' in relative) or (not target.is_relative_to(work / 'gpu-src')) or (not source.is_relative_to(work)) or (inventory.get(source_name) != expected) or (digest(source) != expected):
            raise ValueError('Corrective overlay payload is not approved')
        effective['gpu-src/' + relative] = expected
    return effective

def verify_approved_files(work, approval):
    work = Path(work).resolve()
    try:
        validate_approval(approval)
        inventory = installed_candidate_inventory(work, approval['runtime_files'])
    except (ValueError, OSError) as error:
        raise RuntimeError('Approved release identity or corrective overlay differs; no connection attempted') from None
    for name, expected in inventory.items():
        target = (work / name).resolve()
        if (not target.is_relative_to(work) or Path(name).is_absolute()
                or ':' in name or '\\' in name):
            raise RuntimeError('Invalid approved file path; no connection attempted')
        if not target.is_file() or _digest(target) != expected:
            raise RuntimeError('Approved release file differs: ' + name + '; no connection attempted')
    return {'scope': 'owner-approved-release',
            'accepted_results_sha256': approval['accepted_results_sha256'],
            'release_id': approval['style_release']['release_id'],
            'approved_reference_files': len(approval['runtime_files']),
            'files_verified': len(inventory), 'current_session_generation_tested': False}


def verify_approved_readiness(readiness, approval):
    expected, catalog = approval['style_release'], approval['catalog']
    if (not isinstance(readiness, dict) or readiness.get('ready') is not True
            or readiness.get('foundation_load_count') != 1):
        raise RuntimeError('Kaggle is not ready; no connection attempted')
    cap = readiness.get('style_capabilities')
    if (not isinstance(cap, dict) or cap.get('release_id') != expected['release_id']
            or cap.get('manifest_sha256') != expected['manifest_sha256']
            or not isinstance(cap.get('model_styles'), dict)):
        raise RuntimeError('Kaggle release differs from the accepted release; no connection attempted')
    models, rendered = cap['model_styles'], cap.get('renderer_styles')
    if (set(models) != set(catalog['model_styles'])
            or any(not isinstance(values, list) or any(not isinstance(v, str) for v in values)
                   or len(values) != len(set(values)) for values in models.values())
            or not isinstance(rendered, list) or any(not isinstance(v, str) for v in rendered)
            or len(rendered) != len(set(rendered))
            or {key: sorted(value) for key, value in models.items()} != catalog['model_styles']
            or sorted(rendered) != catalog['renderer_styles']):
        raise RuntimeError('Kaggle catalog differs from the accepted release; no connection attempted')
    installed = rendered + [item for values in models.values() for item in values]
    if not set(expected['enabled_style_ids']).issubset(installed):
        raise RuntimeError('Kaggle expanded styles are incomplete; no connection attempted')


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _read_readiness(key):
    request = Request('http://127.0.0.1:8800/deployment/readiness',
                      headers={'X-AI-Backend-Key': key, 'X-AI-User-Id': 'client-startup'})
    with build_opener(_NoRedirect()).open(request, timeout=30) as response:
        if response.status != 200:
            raise RuntimeError('Kaggle readiness is unavailable; no connection attempted')
        raw = response.read(65537)
        if len(raw) > 65536:
            raise RuntimeError('Kaggle readiness response is too large; no connection attempted')
        return json.loads(raw)


def _backend_key():
    from kaggle_secrets import UserSecretsClient
    key = UserSecretsClient().get_secret('AI_BACKEND_API_KEY') or ''
    if len(key) < 32:
        raise RuntimeError('Enable the existing backend key in Kaggle Secrets')
    return key


def _registrar(work):
    spec = importlib.util.spec_from_file_location('approved_kaggle_registrar', work / 'runtime_registration.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _start_heartbeat(work, website, record_path, key):
    with (work / 'registration.log').open('a') as log:
        process = subprocess.Popen(
            [sys.executable, str(work / 'runtime_registration.py'), website, str(record_path)],
            env={**os.environ, 'AI_BACKEND_API_KEY': key}, stdout=log, stderr=subprocess.STDOUT,
            start_new_session=True)
    return process.pid


def connect_approved_release(work, website, approval, *, key=None, read_readiness=None,
                             registrar=None, start_heartbeat=None):
    """Hash/readiness checks, then the existing authenticated registration. No generation."""
    work = Path(work).resolve()
    record_path = work / 'demo-session.json'
    record = json.loads(record_path.read_text())
    if record.get('heartbeat_pid') or record.get('status') == 'CONNECTED_FOR_REHEARSAL':
        raise RuntimeError('Already connected. Keep the current session running; no new connection attempted')
    evidence = verify_approved_files(work, approval)
    key = key or _backend_key()
    if not isinstance(key, str) or len(key) < 32:
        raise RuntimeError('Missing or short backend key; no connection attempted')
    verify_approved_readiness((read_readiness or _read_readiness)(key), approval)
    registrar = registrar or _registrar(work)
    if not registrar.services_alive(record):
        raise RuntimeError('Existing Kaggle services are not alive; no connection attempted')
    # The unchanged registrar verifies the URL and uses the signed primary lease.
    ack = registrar.register(website, record, key)
    record.update(status='WEBSITE_REGISTERED_HEARTBEAT_PENDING',
                  registration_expires_at=ack['expires_at'], approved_release_validation=evidence,
                  full_generation_verified=False, release_outputs_accepted=True)
    record_path.write_text(json.dumps(record, indent=2))
    record['heartbeat_pid'] = (start_heartbeat or _start_heartbeat)(work, website, record_path, key)
    record['status'] = 'CONNECTED_FOR_REHEARSAL'
    record_path.write_text(json.dumps(record, indent=2))
    print('APPROVED_RELEASE_VERIFIED: no repeated generation batch or visual review.')
    print('CONNECTED TO WEBSITE:', website)
    return {'connected': True, 'release_id': evidence['release_id'],
            'validation_scope': evidence['scope'], 'current_session_generation_tested': False}
