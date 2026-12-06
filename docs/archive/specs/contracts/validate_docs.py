"""Check local specification structure and source ledger, not product acceptance."""
from pathlib import Path
from collections import Counter
from urllib.parse import unquote
import hashlib
import json
import re

SPECS = Path(__file__).resolve().parents[1]
ROOT = SPECS.parents[1]
documents = [SPECS.parent / 'AUDIT_STUDIO_PURPOSE_AND_REQUIREMENTS.md',
             *sorted(SPECS.rglob('*.md')),
             SPECS.parent / 'reference/AUDIT_STUDIO_PURPOSE_AND_REQUIREMENTS.v3_2.md']
failures = []
link_count = 0
for path in documents:
    text = path.read_text()
    if len(re.findall(r'^```', text, re.M)) % 2:
        failures.append(f'{path.name}: unbalanced code fence')
    for match in re.finditer(r'\[[^\]]*\]\((<[^>]+>|[^)]+)\)', text):
        target = match.group(1).strip('<>').split('#')[0]
        if not target or re.match(r'\w+://|mailto:', target):
            continue
        link_count += 1
        if not (path.parent / unquote(target)).exists():
            failures.append(f'{path.name}: missing local link {target}')
    columns = None
    for line_number, line in enumerate(text.splitlines(), 1):
        if line.startswith('|'):
            actual = len(re.split(r'(?<!\\)\|', line)) - 2
            if columns is not None and actual != columns:
                failures.append(f'{path.name}:{line_number}: table width mismatch')
            columns = actual
        else:
            columns = None

patterns = (SPECS / '03-screen-patterns.md').read_text()
expected = [f'{n:02}' for n in range(1, 29)]
assert re.findall(r'^## PAT-(\d{2})', patterns, re.M) == expected
assert re.findall(r'^\| 검증 ID \| PAT-T(\d{2}):', patterns, re.M) == expected
assert len(re.findall(r'^\| 필수 구조 \|', patterns, re.M)) == 28
assert len(re.findall(r'^\| 조건부 구성 \|', patterns, re.M)) == 28
trace = (SPECS / '10-validation-and-traceability.md').read_text()
assert len(re.findall(r'^\| REF-\d{3} \|', trace, re.M)) == 117
review = (SPECS / '13-spec-review-and-findings.md').read_text()
assert re.findall(r'^\| RV-(\d{2}) \|', review, re.M) == [f'{n:02}' for n in range(1, 17)]
assert len(list((SPECS / 'releases').glob('R*.md'))) == 5
for path in SPECS.rglob('*.json'):
    json.loads(path.read_text())
inventory = json.loads((SPECS / 'examples/lucian-inventory.json').read_text())
assert len(inventory['components']) == 128
assert Counter(c['layer'] for c in inventory['components']) == {'common': 44, 'derived': 16, 'composed': 33, 'extended': 35}
ledger = dict(inventory['sources'])
ledger.update({c['source']: c['sha256'] for c in inventory['components']})
for source, digest in ledger.items():
    path = ROOT / source
    if not path.exists():
        failures.append(f'source unavailable: {source}')
    elif hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        failures.append(f'source changed; re-review baseline candidate: {source}')
if failures:
    raise SystemExit('\n'.join(failures))
print(f'PASS: {len(documents)} Markdown files; {link_count} local links; 28 pattern pairs; 117 reference rows; 16 findings; 5 release plans; 128 component sources.')
print('Scope: structure and installed source identity only, not semantic or runtime acceptance.')
