# 현재 코드와 명세의 적대적 검증

버전: 0.2 / 검증일: 2026-12-05 / 범위: 로컬 모듈·실제 HTTP handler의 합성 입력, 실제 브라우저/외부 프로젝트 미실행

[문제 해결](15-unresolved-problems-and-remedies.md) · [원시 결과](evidence/adversarial-current.json) · [재현 스크립트](contracts/adversarial_current.mjs)

## 1. 공격 가정과 대조군

연결된 수집기가 버그나 조작으로 거짓 payload를 보낼 수 있고, 같은 CSS 선택자가 다른 업무 레코드에 재사용되며, 설치 패키지의 메타데이터·symlink도 신뢰할 수 없다고 가정했다. 실사용 자료·인증정보를 읽거나 외부 서비스에 요청하지 않았다. 임시 프로젝트만 생성·제거하고 HTTP listener 없이 실제 handler를 호출했다.

수정 전 `npm test`는 15개 모두 통과했다. 추가 검사는 13건 중 대조군 3건 통과, 안전 기대 조건 10건 미충족이다. 이를 곧바로 ‘외부에서 악용 가능한 취약점 10개’로 세지 않는다. 보조 함수 계약 공백·현재 수집 결함·배포 profile 제약을 아래에서 구분한다.

수정 전 원시 결과는 보존한다. 현재 코드 재현: `node docs/specs/contracts/adversarial_current.mjs`. 기본 출력은 `adversarial-after-remediation.json`이며 이전 실패 파일에 덮어쓰지 않는다. exit 1은 기대 조건 위반, exit 2는 실험 오류다. PASS가 나오도록 기존 결함을 정답으로 바꾸지 않았다. 원시 결과는 테스트한 소스 hash·Node·OS를 포함한다. 판정 위조 시험은 크기가 맞는 합성 PNG를 사용하고, 크기 불일치 시험만 별도의 1×1 PNG를 사용하여 거부 원인을 섞지 않았다.

## 2. 발견과 적합성 판단

| ID | 관측·코드 위치 | 문제 적합성·반증 한계 | 해결·공개 차단 |
| --- | --- | --- | --- |
| ADV-01 | `verdict`가 unverified/execution-error/알 수 없는 status를 PASS로 반환; [store](../../src/store.mjs) | 함수에서 재현. 현 UI가 해당 상태를 입력하는 경로는 증명하지 않음; 새 명세/legacy 전환 시 차단 요인 | status allowlist, unknown 거부, obligation 기반 집계; R1 |
| ADV-02 | freshness=stale인 pass도 PASS; [store](../../src/store.mjs) | 현재 함수에 freshness 계약 자체가 없음. 현재 live UI 침해가 아니라 R2 전환 공백 | current/frozen 평가 분리; R2 |
| ADV-03 | 다른 projectId도 compare 가능; [store](../../src/store.mjs) | helper에서 재현. 현재 호출자는 screenId로 선필터하므로 서버 간 혼입 악용은 미입증 | helper·caller 모두 context 검사; R1 비교 |
| ADV-04 | 같은 selector에 record-b가 있어 record-a의 사라진 문제를 resolved 처리; [store](../../src/store.mjs) | 실제 비교 함수가 업무 키를 무시함. 합성 교체 행에서 재현; 브라우저 재정렬 통합은 미실행 | stable key·재매칭 근거·관련 검사 결과, unknown이면 needs-review; R1 |
| ADV-05 | 승인 gap=16px인데 수집기가 expected=8px/status=pass를 보내면 그대로 pass 저장; [server](../../src/server.mjs), [audit](../../src/audit.mjs) | 인증된 수집 API에서 재현. 전체 판정은 수동 항목 때문에 REVIEW였으므로 전체 PASS 위조로 과장하지 않음 | payload 판정 불신, 서버 기준 재계산·원시 측정 provenance; R1 |
| ADV-06 | 1×1 PNG를 1280×900 화면 증거로 저장; [server](../../src/server.mjs) | 축소/crop 메타데이터 없이 허용. 좌표 대응을 보장 못함 | 실제 raster 크기·scale·crop bounds·DPR 계약; R1 |
| ADV-07 | 음수 viewportWidth 요청도 HTTP 200; [server](../../src/server.mjs) | 실제 수집 경계 오류. 합성 입력에서 재현 | 범위 제한·finite·양수 검사; R1 |
| ADV-08 | PNG signature+0 바이트를 채운 24바이트 파일도 HTTP 200; [server](../../src/server.mjs) | signature 검사는 디코딩 성공이 아님 | 검증된 디코더·파일/decoded pixel 한도·정합성 확인; R1 |
| ADV-09 | Origin 없는 GET /api/state가 token을 반환 | 로컬 trusted-host bootstrap 의도와 일치할 수 있음. 외부 Origin 거부 통과, 원격 침입 미입증 | 로컬/공유 서버 profile 분리. 공유 서버 read·bootstrap 인증 gate; R4 공유 배포 |
| ADV-10 | CSS export가 패키지 밖 합성 파일로 symlink이면 토큰으로 읽음; [library](../../src/library.mjs) | package code 실행은 하지 않지만 lexical 경로 제한이 real path를 막지 못함. 실제 비밀 유출은 시도하지 않음 | 승인 package/workspace roots·realpath·경쟁 안전한 파일 열기·크기 제한; R1 import |

통과한 대조군: CTRL-01 외부 Origin 요청 403, CTRL-02 변경된 policyKey 요청 409, CTRL-03 유효한 1280×900 합성 PNG와 정상 기준의 수집 200. 이 방어는 유효하지만 동일 policyKey 안의 수집 값 위조나 이미지 정합성까지 검증하지 않는다.

## 3. 해결안도 공격한다

[해결 모델 결과](evidence/resolution-models.json)는 정상·오류·반례 34건이다. 첫 모델 이후 추가한 NaN 기준값·음수 오차·다른 viewport·양쪽 unknown role 사례도 검사했다. [새 경계 schema 검사](contracts/validate_boundary_contracts.py) 12건은 shape 검증이며 provenance 진실성이나 정제 성공을 보장하지 않는다.

서버 재판정은 수집기가 보낸 expected/status 위조를 막지만 actual 자체가 거짓이면 별도 관찰 경로 없이는 알아낼 수 없다. 해시·인증은 바이트 무결성과 송신자 확인이지 실제 렌더링의 진실성 증명이 아니다. 이 한계를 evidence trust tier와 보고서에 표시한다.

## 4. 아직 실행하지 않은 공격 축

동일 provenance의 위조 DOM/이미지 동시 생성, observer 감지 밖 변화, HMR·폰트 로드 경합, frame/3D 변환·가상 목록의 누락, worker 이중 실행·디스크 full·migration 중단, 실제 extension 권한 수명, UI keyboard trap, LLM prompt injection, 실제 28패턴·128종 조합은 미검증이다. ‘적대적 검증 완료’로 묶지 않고 각 공개 gate에 남긴다.

## 5. 수정 후 제한된 재검증

2026-12-05 수집·판정·비교·패키지 읽기 경계를 수정했다. [수정 후 원시 결과](evidence/adversarial-after-remediation.json)는 13건 통과이며, `npm test`는 신규 경계 검사 포함 22건 통과했다. ADV-09는 로컬 bootstrap 자체를 실패로 보던 이전 기준 대신 **공유 profile의 로컬 인증 사용 금지**를 검사한다. 현재 shared profile은 시작을 거부하며 공유 서버 인증이 구현된 것은 아니다. 나머지 반례는 오류를 거부하거나 보수적 상태로 유지한다.

PNG 전체 디코딩·CRC·크기/배율·해시, 승인 규칙 재판정, unknown/stale 보수 집계, 다른 프로젝트 비교 거부, 업무 키 없는 소실의 needs-review, 외부 CSS symlink 거부를 반영했다. 세부 변경과 한계는 [19 구현 기록](19-remediation-implementation.md)을 따른다. §4의 미검증 축과 전체 R1 공개 gate는 유지한다.
