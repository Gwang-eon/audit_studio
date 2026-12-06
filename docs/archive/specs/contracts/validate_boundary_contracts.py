"""Check new boundary schema shapes; semantic authenticity is not implied."""
from pathlib import Path
from copy import deepcopy
import json
from jsonschema import Draft202012Validator
BASE = Path(__file__).resolve().parents[1]
validators = {}; examples = {}
for name in ('evidence-image', 'check-result'):
    schema = json.loads((BASE / f'contracts/{name}.schema.json').read_text())
    Draft202012Validator.check_schema(schema)
    validators[name] = Draft202012Validator(schema)
    examples[name] = json.loads((BASE / f'examples/{name}.synthetic.json').read_text())
cases = [
 ('image-pending-shape', 'evidence-image', [], True),
 ('image-negative-pixels', 'evidence-image', [('pixelWidth', -1)], False),
 ('image-zero-scale', 'evidence-image', [('rasterScale', 0)], False),
 ('image-invalid-hash', 'evidence-image', [('sha256', 'not-a-digest')], False),
 ('image-unknown-redaction', 'evidence-image', [('redaction.status', 'trust-me')], False),
 ('result-valid-fail-shape', 'check-result', [], True),
 ('result-unknown-status', 'check-result', [('status', 'invented')], False),
 ('result-no-evidence', 'check-result', [('evidenceRefs', [])], False),
 ('result-NA-without-reason', 'check-result', [('status', 'not-applicable')], False),
 ('result-unverified-with-reason', 'check-result', [('status', 'unverified'), ('measurement', None), ('evidenceRefs', []), ('reasonCodes', ['inaccessible'])], True),
 ('result-negative-tolerance', 'check-result', [('measurement.tolerance', -1)], False),
 ('result-duplicate-evidence', 'check-result', [('evidenceRefs', ['image1', 'image1'])], False),
]
for name, kind, edits, expected in cases:
    value = deepcopy(examples[kind])
    for key, replacement in edits:
        parts = key.split('.'); node = value
        for part in parts[:-1]: node = node[part]
        node[parts[-1]] = replacement
    errors = list(validators[kind].iter_errors(value))
    assert bool(not errors) == expected, (name, [e.message for e in errors])
print(f'PASS: {len(cases)} boundary schema cases. Pending image example is not publishable evidence.')
print('No ACL, actual-byte digest, redaction quality, trusted-worker or production integration verified by this command.')
