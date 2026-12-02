"""Optional real-archive rehearsal. No GPU, LLM, hosting or registration."""
import importlib.util
import os
from pathlib import Path

import pytest


def test_actual_approved_archives_replay_to_the_installed_release(tmp_path):
    context = os.environ.get('RUNPOD_REAL_BUILD_CONTEXT')
    inputs = os.environ.get('RUNPOD_PRIVATE_INPUTS')
    if not context or not inputs:
        pytest.skip('Requires explicit local build context and private inputs')
    context = Path(context)
    spec = importlib.util.spec_from_file_location('real_replay_runtime', context / 'runtime.py')
    runtime = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(runtime)
    work = tmp_path / 'stage'
    setup = runtime.assemble(inputs, work, root=context)
    checks = runtime.load_preflight(context)
    staged = checks.verify_release(work, context, staged=True)
    assert staged['files_verified'] == 157
    assert staged['pending_worker_overlay_files'] == 11
    output = tmp_path / 'offline-overlay-records'
    output.mkdir()
    # These helpers only verify and copy approved files. No model loads/processes.
    setup.install_overlay(work / 'gpu-src', work / 'optimized-worker.json', output)
    setup.install_candidate(work / 'gpu-src', work / 'cpu-src', output)
    final = checks.verify_release(work, context)
    assert final['approved_reference_files'] == 157
    assert final['files_verified'] == 161
    assert final['pending_worker_overlay_files'] == 0
    assert final['current_session_generation_tested'] is False
    import shutil,json
    from scripts import kaggle_defense_connection as backup
    shutil.copyfile(context / 'registration.py', work / 'runtime_registration.py')
    approval = json.loads((context / 'accepted-release.json').read_bytes())
    assert backup.verify_approved_files(work, approval)['files_verified'] == 161
    # Run the embedded connection cell in a clean namespace, but omit its final
    # connection invocation. This checks all standalone imports and definitions.
    import ast
    root = Path(__file__).resolve().parents[2]
    notebook = json.loads((root / 'client/beautycore_kaggle_defense_backup_20261128.ipynb').read_bytes())
    code = ''.join([cell for cell in notebook['cells'] if cell['cell_type'] == 'code'][2]['source'])
    tree = ast.parse(code)
    tree.body = [node for node in tree.body if not (isinstance(node, ast.Assign)
        and any(isinstance(target, ast.Name) and target.id == 'connection' for target in node.targets))]
    namespace = {}
    exec(compile(tree, '<standalone-backup-cell>', 'exec'), namespace)
    assert namespace['verify_approved_files'](work, namespace['APPROVED_RELEASE'])['files_verified'] == 161
    # A changed receipt must fail before readiness, registration or heartbeat.
    from copy import deepcopy
    from types import SimpleNamespace
    from unittest.mock import Mock
    changed = deepcopy(approval)
    changed['accepted_results_sha256'] = '0' * 64
    (work / 'demo-session.json').write_text(json.dumps({'status': 'READY_FOR_REHEARSAL'}))
    read, registrar, heartbeat = Mock(), SimpleNamespace(register=Mock()), Mock()
    with pytest.raises(RuntimeError, match='identity or corrective overlay'):
        namespace['connect_approved_release'](work, 'https://example.com', changed,
            key='fixture-only-key-01234567890123456789', read_readiness=read,
            registrar=registrar, start_heartbeat=heartbeat)
    read.assert_not_called()
    registrar.register.assert_not_called()
    heartbeat.assert_not_called()
    (work / 'gpu-src/backend/app/makeup_contract.py').write_bytes(b'tampered')
    with pytest.raises(ValueError, match='Accepted runtime file differs'):
        checks.verify_release(work, context)


def test_companion_preserves_existing_setup_and_registration_protocol():
    import ast,json
    root = Path(__file__).resolve().parents[2]
    original=json.loads((root/'client/beautycore_kaggle_start_connect_20261122.ipynb').read_bytes())
    companion=json.loads((root/'client/beautycore_kaggle_defense_backup_20261128.ipynb').read_bytes())
    codes=lambda value:[cell['source'] for cell in value['cells'] if cell['cell_type']=='code']
    assert codes(original)[:2] == codes(companion)[:2]
    assert len(codes(companion)) == 3
    original=ast.parse((root/'scripts/kaggle_approved_connection.py').read_text())
    companion=ast.parse((root/'scripts/kaggle_defense_connection.py').read_text())
    functions=lambda tree:{node.name:ast.dump(node,include_attributes=False) for node in tree.body if isinstance(node,(ast.FunctionDef,ast.ClassDef))}
    before,after=functions(original),functions(companion)
    for name,body in before.items():
        if name != 'verify_approved_files':
            assert after[name] == body, name
