"""Executable solution models, not production fixes.
Uses synthetic data, jsonschema (separate contract checks), Pillow, and temporary files.
"""
from pathlib import Path
from copy import deepcopy
from io import BytesIO
from datetime import datetime, timezone
import hashlib
import json
import math
import sys
import tempfile
from PIL import Image

KNOWN = {'pass', 'fail', 'not-applicable', 'not-run', 'unreachable', 'execution-error', 'unverified', 'candidate'}
CONTEXT = ('projectId', 'appId', 'environmentId', 'caseId', 'baselineDigest', 'stateId', 'roleRef', 'dataSeed', 'viewportFingerprint', 'theme', 'density', 'locale', 'browserFingerprint')


def aggregate(obligations, results):
    """Caller supplies server-selected current result per obligation and locked context."""
    expected = set(obligations)
    if len(expected) != len(obligations):
        return 'CONTRACT_ERROR'
    ids = [r['obligationId'] for r in results]
    if len(set(ids)) != len(ids) or not set(ids).issubset(expected):
        return 'CONTRACT_ERROR'
    if any(r['status'] not in KNOWN for r in results):
        return 'CONTRACT_ERROR'
    current = [r for r in results if r['freshness'] == 'current']
    if any(r['status'] == 'fail' for r in current):
        return 'FAIL'
    complete = [r for r in current if r['status'] in {'pass', 'not-applicable'}]
    if len(complete) != len(expected):
        return 'INCOMPLETE'
    if not expected or all(r['status'] == 'not-applicable' for r in complete):
        return 'NO_APPLICABLE_TARGETS'
    return 'PASS_DECLARED_SCOPE'


def resolution(before, after):
    # Unknown IDs cannot accidentally compare equal and authorize resolution.
    if any(not before.get(k) or before.get(k) != after.get(k) for k in CONTEXT):
        return 'needs-review'
    if not before.get('instanceKey') or before['instanceKey'] != after.get('instanceKey'):
        return 'needs-review'
    if not after.get('changedSourceRef'):
        return 'needs-review'
    if after.get('freshness') != 'current' or after.get('checkStatus') != 'pass':
        return 'needs-review'
    return 'resolved'


def numeric_check(rule, measurement, collector_claim=None):
    """Expected value is an immutable server-side approved rule, never collector_claim."""
    if rule['status'] != 'approved' or measurement.get('unit') != rule['unit']:
        return 'unverified'
    if any(not isinstance(rule[k], (int, float)) or isinstance(rule[k], bool) or not math.isfinite(rule[k]) for k in ('expected', 'tolerance')) or rule['tolerance'] < 0:
        return 'invalid-baseline'
    value = measurement.get('actual')
    if not isinstance(value, (int, float)) or isinstance(value, bool) or not math.isfinite(value):
        return 'unverified'
    return 'pass' if abs(value - rule['expected']) <= rule['tolerance'] else 'fail'


def inspect_image(blob, manifest, context, limits):
    if any(manifest.get(k) != v for k, v in context.items()):
        return 'context-mismatch'
    if len(blob) > limits['bytes'] or hashlib.sha256(blob).hexdigest() != manifest['sha256']:
        return 'bytes-or-digest-mismatch'
    width, height = manifest['cssWidth'], manifest['cssHeight']
    scale = manifest['rasterScale']
    if not all(isinstance(n, (int, float)) and not isinstance(n, bool) and math.isfinite(n) and n > 0 for n in (width, height, scale)):
        return 'invalid-dimensions'
    try:
        with Image.open(BytesIO(blob)) as im:
            if im.format != 'PNG' or im.width * im.height > limits['pixels']:
                return 'unsupported-or-too-large'
            expected = (round(width * scale), round(height * scale))
            if im.size != expected:
                return 'raster-bounds-mismatch'
            im.verify()
        with Image.open(BytesIO(blob)) as im:
            im.load()  # Actual decode in addition to header/CRC verification.
    except Exception:
        return 'invalid-png'
    return 'valid-linked-image'


def approved_path(candidate, roots):
    resolved = Path(candidate).resolve(strict=True)
    allowed = [Path(root).resolve(strict=True) for root in roots]
    return any(resolved.is_relative_to(root) for root in allowed)


CASES = []
def check(case_id, name, expected, actual):
    CASES.append({'id': case_id, 'name': name, 'expected': expected, 'actual': actual, 'pass': expected == actual})

r = {'obligationId': 'o1', 'status': 'pass', 'freshness': 'current'}
check('SOL-01', 'known valid scope', 'PASS_DECLARED_SCOPE', aggregate(['o1'], [r]))
check('SOL-02', 'unknown status', 'CONTRACT_ERROR', aggregate(['o1'], [dict(r, status='invented')]))
check('SOL-03', 'stale pass', 'INCOMPLETE', aggregate(['o1'], [dict(r, freshness='stale')]))
check('SOL-04', 'missing obligation', 'INCOMPLETE', aggregate(['o1', 'o2'], [r]))
check('SOL-05', 'duplicate result', 'CONTRACT_ERROR', aggregate(['o1'], [r, r]))
check('SOL-06', 'all NA', 'NO_APPLICABLE_TARGETS', aggregate(['o1'], [dict(r, status='not-applicable')]))
check('SOL-07', 'empty scope', 'NO_APPLICABLE_TARGETS', aggregate([], []))
check('SOL-08', 'current fail plus missing', 'FAIL', aggregate(['o1', 'o2'], [dict(r, status='fail')]))
check('SOL-09', 'execution error', 'INCOMPLETE', aggregate(['o1'], [dict(r, status='execution-error')]))
ctx = {'projectId': 'p1', 'appId': 'a1', 'environmentId': 'dev', 'caseId': 'case1', 'baselineDigest': 'baseline1', 'stateId': 'default', 'roleRef': 'tester', 'dataSeed': 'seed1', 'viewportFingerprint': '1280x900-dpr1', 'theme': 'light', 'density': 'comfortable', 'locale': 'ko', 'browserFingerprint': 'test-browser'}
before = dict(ctx, instanceKey='row:a', build='old')
after = dict(ctx, instanceKey='row:a', build='new', changedSourceRef='synthetic-commit', freshness='current', checkStatus='pass')
check('SOL-10', 'real same-record correction', 'resolved', resolution(before, after))
check('SOL-11', 'other project', 'needs-review', resolution(before, dict(after, projectId='p2')))
check('SOL-12', 'selector reused by different record', 'needs-review', resolution(before, dict(after, instanceKey='row:b')))
check('SOL-13', 'baseline weakened', 'needs-review', resolution(before, dict(after, baselineDigest='weaker')))
check('SOL-14', 'no source change evidence', 'needs-review', resolution(before, dict(after, changedSourceRef=None)))
check('SOL-15', 'missing business key', 'needs-review', resolution(dict(before, instanceKey=None), dict(after, instanceKey=None)))
rule = {'expected': 16, 'tolerance': 0.5, 'unit': 'css-px', 'status': 'approved'}
check('SOL-16', 'forged expected/status ignored', 'fail', numeric_check(rule, {'actual': 8, 'unit': 'css-px'}, {'expected': 8, 'status': 'pass'}))
check('SOL-17', 'normal measurement', 'pass', numeric_check(rule, {'actual': 16, 'unit': 'css-px'}))
check('SOL-18', 'no silent unit conversion', 'unverified', numeric_check(rule, {'actual': 16, 'unit': 'rem'}))
check('SOL-19', 'nonfinite measurement', 'unverified', numeric_check(rule, {'actual': float('nan'), 'unit': 'css-px'}))
check('SOL-20', 'unapproved rule', 'unverified', numeric_check(dict(rule, status='draft'), {'actual': 16, 'unit': 'css-px'}))
buffer = BytesIO(); Image.new('RGB', (20, 10), (90, 90, 90)).save(buffer, format='PNG'); blob = buffer.getvalue()
manifest = {'projectId': 'p1', 'captureId': 'c1', 'revision': 4, 'sha256': hashlib.sha256(blob).hexdigest(), 'cssWidth': 10, 'cssHeight': 5, 'rasterScale': 2}
evidence_context = {'projectId': 'p1', 'captureId': 'c1', 'revision': 4}
limits = {'bytes': 100000, 'pixels': 1000}
check('SOL-21', 'valid DPR/raster-linked PNG', 'valid-linked-image', inspect_image(blob, manifest, evidence_context, limits))
check('SOL-22', 'wrong bounds', 'raster-bounds-mismatch', inspect_image(blob, dict(manifest, cssWidth=1280), evidence_context, limits))
check('SOL-23', 'negative viewport', 'invalid-dimensions', inspect_image(blob, dict(manifest, cssWidth=-1), evidence_context, limits))
invalid = bytes.fromhex('89504e470d0a1a0a') + bytes(16)
check('SOL-24', 'signature-only PNG', 'invalid-png', inspect_image(invalid, dict(manifest, sha256=hashlib.sha256(invalid).hexdigest()), evidence_context, limits))
check('SOL-25', 'image digest changed', 'bytes-or-digest-mismatch', inspect_image(blob, dict(manifest, sha256='0' * 64), evidence_context, limits))
check('SOL-26', 'cross-project evidence', 'context-mismatch', inspect_image(blob, dict(manifest, projectId='p2'), evidence_context, limits))
check('SOL-27', 'decoded pixel cap', 'unsupported-or-too-large', inspect_image(blob, manifest, evidence_context, dict(limits, pixels=100)))
with tempfile.TemporaryDirectory(prefix='audit-path-model-') as directory:
    root = Path(directory); package = root / 'package'; package.mkdir()
    inside = package / 'valid.css'; inside.write_text('synthetic')
    outside = root / 'outside.css'; outside.write_text('synthetic')
    link = package / 'external.css'; link.symlink_to(outside)
    check('SOL-28', 'authorized package source', True, approved_path(inside, [package]))
    check('SOL-29', 'symlink outside approved root', False, approved_path(link, [package]))
    check('SOL-30', 'explicitly allowed workspace root', True, approved_path(link, [package, root]))

# Attack the proposed fixes as well, using counterexamples outside the first set.
check('SOL-31', 'nonfinite approved expectation', 'invalid-baseline', numeric_check(dict(rule, expected=float('nan')), {'actual': 16, 'unit': 'css-px'}))
check('SOL-32', 'negative approved tolerance', 'invalid-baseline', numeric_check(dict(rule, tolerance=-1), {'actual': 16, 'unit': 'css-px'}))
check('SOL-33', 'same record different viewport', 'needs-review', resolution(before, dict(after, viewportFingerprint='640x900-dpr1')))
check('SOL-34', 'unknown role in both runs', 'needs-review', resolution(dict(before, roleRef=None), dict(after, roleRef=None)))

report = {'generatedAt': datetime.now(timezone.utc).isoformat(), 'scope': 'Synthetic solution models only; no production modules changed or runtime acceptance implied', 'limitations': ['Image linkage does not establish that collector observed reality truthfully.', 'Scope discovery, authentication, persistence, TOCTOU-safe file reads and semantic UX evaluation are not modeled.', 'Comparison model covers selected invariants; full environment fingerprint remains required.'], 'cases': CASES, 'passed': sum(c['pass'] for c in CASES), 'failed': sum(not c['pass'] for c in CASES)}
if len(sys.argv) > 1:
    Path(sys.argv[1]).write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
print(f"Solution models: {report['passed']} PASS, {report['failed']} FAIL; not application fixes.")
raise SystemExit(bool(report['failed']))
