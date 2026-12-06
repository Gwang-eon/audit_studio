"""Validate documentation contracts and synthetic cases, not the application runtime.
Requires Python 3 and jsonschema with Draft 2020-12 support.
"""
from pathlib import Path
from copy import deepcopy
import json
from jsonschema import Draft202012Validator, FormatChecker

ROOT = Path(__file__).resolve().parents[1]
SCHEMA = json.loads((ROOT / 'contracts/capture.schema.json').read_text())
VALID = json.loads((ROOT / 'examples/capture.valid.json').read_text())
Draft202012Validator.check_schema(SCHEMA)
VALIDATOR = Draft202012Validator(SCHEMA, format_checker=FormatChecker())
SESSION = dict(VALID['context'])


def errors(capture):
    result = [f'schema:{e.json_path}:{e.message}' for e in VALIDATOR.iter_errors(capture)]
    if result:
        return result
    if capture['context'] != SESSION:
        result.append('context-mismatch')
    for key in ('frames', 'scrollContexts', 'elements', 'artifacts'):
        ids = [item['id'] for item in capture[key]]
        if len(ids) != len(set(ids)):
            result.append(f'duplicate-{key}-id')
    frames = {item['id']: item for item in capture['frames']}
    if sum(item['parentId'] is None for item in frames.values()) != 1:
        result.append('invalid-root-frame-count')
    scrolls = {item['id']: item for item in capture['scrollContexts']}
    elements = {item['id']: item for item in capture['elements']}
    for records, label in ((frames, 'frame'), (elements, 'element')):
        for item in records.values():
            seen = {item['id']}
            parent = item['parentId']
            while parent is not None:
                if parent not in records:
                    result.append(f'missing-{label}-parent')
                    break
                if parent in seen:
                    result.append(f'cyclic-{label}-parent')
                    break
                seen.add(parent)
                parent = records[parent]['parentId']
    for scroll in scrolls.values():
        if scroll['frameId'] not in frames:
            result.append('missing-scroll-frame')
    keys = []
    for element in elements.values():
        keys.append((element['frameId'], element['instanceKey']))
        if element['frameId'] not in frames:
            result.append('missing-element-frame')
        sc = scrolls.get(element['scrollContextId'])
        if not sc or sc['frameId'] != element['frameId']:
            result.append('invalid-scroll-context')
        parent = elements.get(element['parentId'])
        if parent and parent['frameId'] != element['frameId']:
            result.append('cross-frame-dom-parent')
    if len(keys) != len(set(keys)):
        result.append('duplicate-instance-key')
    for artifact in capture['artifacts']:
        if artifact['revision'] != capture['revision']:
            result.append('artifact-revision-mismatch')
        if not artifact['redacted']:
            result.append('redaction-required-by-fixture-policy')
    if capture['coverage']['completeness'] == 'complete' and capture['coverage']['missing']:
        result.append('complete-with-missing-coverage')
    if capture['stability']['state'] != 'stable' and not capture['stability']['reasons']:
        result.append('missing-stability-reason')
    return result


def set_path(doc, path, value):
    node = doc
    for part in path[:-1]:
        node = node[part]
    node[path[-1]] = value


CASES = [
    ('valid-synthetic-partial', [], True),
    ('negative-width', [(['elements', 0, 'rect', 'width'], -1)], False),
    ('wrong-project', [(['context', 'projectId'], 'p-2')], False),
    ('wrong-epoch', [(['context', 'epoch'], 0)], False),
    ('mixed-revisions', [(['artifacts', 0, 'revision'], 41)], False),
    ('missing-parent', [(['elements', 0, 'parentId'], 'missing')], False),
    ('parent-cycle', [(['elements', 0, 'parentId'], 'el-1')], False),
    ('wrong-frame', [(['elements', 0, 'frameId'], 'missing')], False),
    ('partial-without-reason', [(['coverage', 'missing'], [])], False),
    ('complete-with-missing', [(['coverage', 'completeness'], 'complete')], False),
    ('unredacted', [(['artifacts', 0, 'redacted'], False)], False),
    ('unstable-without-reason', [(['stability', 'state'], 'unstable')], False),
    ('unsupported-schema', [(['schemaVersion'], '99')], False),
    ('valid-stable-complete', [(['coverage', 'missing'], []), (['coverage', 'completeness'], 'complete')], True),
]

# Review regressions assert a specific rejection, not just any failure.
SECOND_FRAME = {'id': 'child', 'parentId': 'root'}
SECOND_ELEMENT = dict(VALID['elements'][0], id='el-2', instanceKey='list:row:43')
REVIEW_CASES = [
    ('multiple-root-frames', [(['frames'], [VALID['frames'][0], {'id': 'other', 'parentId': None}])], 'invalid-root-frame-count'),
    ('frame-cycle', [(['frames', 0, 'parentId'], 'root')], 'cyclic-frame-parent'),
    ('missing-frame-parent', [(['frames', 0, 'parentId'], 'missing')], 'missing-frame-parent'),
    ('duplicate-artifact', [(['artifacts'], [VALID['artifacts'][0], VALID['artifacts'][0]])], 'duplicate-artifacts-id'),
    ('duplicate-instance', [(['elements'], [VALID['elements'][0], dict(SECOND_ELEMENT, instanceKey=VALID['elements'][0]['instanceKey'])])], 'duplicate-instance-key'),
    ('wrong-scroll-reference', [(['elements', 0, 'scrollContextId'], 'missing')], 'invalid-scroll-context'),
    ('cross-frame-parent', [(['frames'], [VALID['frames'][0], SECOND_FRAME]), (['scrollContexts'], [VALID['scrollContexts'][0], {'id': 'child-scroll', 'frameId': 'child', 'x': 0, 'y': 0}]), (['elements'], [VALID['elements'][0], dict(SECOND_ELEMENT, parentId='el-1', frameId='child', scrollContextId='child-scroll')])], 'cross-frame-dom-parent'),
    ('inaccessible-invented-geometry', [(['elements', 0, 'mapping'], 'inaccessible')], 'schema:'),
    ('inaccessible-missing-reason', [(['elements', 0, 'mapping'], 'inaccessible'), (['elements', 0, 'rect'], None)], 'schema:'),
    ('inaccessible-with-quad', [(['elements', 0, 'mapping'], 'inaccessible'), (['elements', 0, 'rect'], None), (['elements', 0, 'geometryUnavailableReason'], 'frame-denied'), (['elements', 0, 'quad'], [{'x': 0, 'y': 0}] * 4)], 'schema:'),
    ('valid-inaccessible', [(['elements', 0, 'mapping'], 'inaccessible'), (['elements', 0, 'rect'], None), (['elements', 0, 'geometryUnavailableReason'], 'frame-denied')], None),
    ('old-contract-rejected', [(['schemaVersion'], '0.1')], 'schema:'),
]

if __name__ == '__main__':
    for name, changes, expected in CASES:
        sample = deepcopy(VALID)
        for path, value in changes:
            set_path(sample, path, value)
        actual_errors = errors(sample)
        assert (not actual_errors) == expected, (name, actual_errors)
    for name, changes, expected_error in REVIEW_CASES:
        sample = deepcopy(VALID)
        for path, value in changes:
            set_path(sample, path, value)
        actual_errors = errors(sample)
        if expected_error is None:
            assert not actual_errors, (name, actual_errors)
        else:
            assert any(e.startswith(expected_error) for e in actual_errors), (name, actual_errors)
    assert 20 / 25 == 0.8
    assert round(30 / 90 * 100, 1) == 33.3
    point, origin, pan, zoom = (140, 240), (100, 200), (20, 30), .5
    canvas = tuple(p + zoom * (x - o) for p, x, o in zip(pan, point, origin))
    restored = tuple(o + (x - p) / zoom for o, x, p in zip(origin, canvas, pan))
    assert canvas == (40, 50) and restored == point
    print(f'PASS: {len(CASES) + len(REVIEW_CASES)} capture contract cases; coverage arithmetic; canvas coordinate example.')
    print('Scope: documentation examples only. No connector, UI, engine or realtime acceptance tests executed.')
