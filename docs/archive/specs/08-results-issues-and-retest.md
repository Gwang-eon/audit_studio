# 검사 판정, 이슈 생명주기 및 재검증

버전: 0.2 / 작성일: 2026-12-05 / 상태: 구현·검증용 설계 초안

동작·검증 계약의 제안이며 구현 통과 기록이 아니다. 상위 기준은 [문서 지도](../AUDIT_STUDIO_PURPOSE_AND_REQUIREMENTS.md)다.

## 1. 상태의 분리

| 축 | 값 |
| --- | --- |
| Baseline | draft, in-review, approved, superseded, retired |
| Scope | included, approved-exclusion; 이번 계획 selected/not-selected |
| Check | not-run, unreachable, execution-error, unverified, candidate, fail, pass, not-applicable |
| Freshness | current, stale, unknown, frozen |
| Candidate 검토 | pending, accepted, rejected |
| Issue | open, proposed, applied, awaiting-retest, resolved, deferred, target-missing, retired-feature |

검사 결과와 이슈 상태는 다른 저장소/이력이다. 보류는 fail을 pass로 만들지 않는다. 후보 기각은 reason·reviewer·증거와 함께 남긴다. 수집 불가와 사용자 문제를 execution-error/fail로 구분한다.

상태 allowlist 밖의 입력은 계약 오류다. 알려지지 않은 문자열을 기본 pass로 처리하지 않는다. legacy 상태는 명시적 변환 표로 옮기고 변환 불가 값은 unverified+reason으로 남긴다. 같은 obligation의 중복 최종 결과·다른 scope의 결과도 집계 전 거부한다. 실제 제품의 해당 공백은 [ADV-01~04](16-adversarial-assessment.md)에 기록돼 있다.

## 2. 판정 함수

baseline 미승인→candidate 또는 unverified. 적용 조건 false+근거→not-applicable. 조건 unknown→unverified. 필요한 evidence/능력 없음→unverified. 승인 기준과 비교 가능한 증거 있음→pass/fail. 검사기가 중단되거나 내부 오류→execution-error.

필수 슬롯이 없어도 해당 영역 전체 수집·존재 조건이 확인되면 fail이다. 대상이 안 보인다는 이유만으로 missing 여부를 확정하지 않는다. 실제 검사 항목에 대해 결정적 상태 하나를 저장하고 이전 시도는 history로 연결한다.

## 3. 전체 범위와 실행 계획 집계

U=범위 버전의 전체 예상 검사, X=승인 범위 제외, E=U−X, P=이번 계획의 E 부분집합. 미지원·샘플링 미선정·오류를 X로 자동 이동하지 않는다. 상세화하지 못한 화면·상태가 남으면 ‘범위 정의 미완료’다.

C=E에서 유효한 pass+fail+not-applicable. 전체 판정 완료율=C/|E|, 계획 완료율=P의 완료수/|P|, 적합률=pass/(pass+fail). 분모 0은 계산 불가다. 실패도 ‘판정 완료’에 포함되므로 완료율을 품질 점수로 표시하지 않는다.

‘유효한 결과’는 평가 기준 시점의 선택 함수로 고정한다. live 집계는 context·baseline·scope가 일치하고 freshness=current인 결과만 C와 적합률에 넣는다. stale/unknown/frozen은 live 완료수에서 제외한다. frozen 보고서는 고정할 당시 선택된 결과 ID와 판정 상태를 저장하며 이후 화면 변화로 과거 수치를 다시 계산하지 않는다. stale fail은 과거 실패로 보이되 현재 종합 fail로 합산하지 않고 현재 미완료로 표시한다. 기존 이슈는 별도로 열린 상태를 유지한다.

예시: U=100, X=10, P=30, pass=20, fail=5, NA=5 → 전체33.3%, 계획100%, 적합80%, 미검증60, 종합fail. 전부 제외 또는 NA는 평가 대상 없음이며 제품 pass가 아니다.

집계마다 범위·기준·평가 시점·결과 선택 정책을 고정한다. 현재 결과에는 같은 obligation의 유효한 최신 결과 하나만 사용한다. 과거 성공만 골라 합치거나 retries를 여러 완료로 세지 않는다. 표시 필터·export 선택은 집계에 영향이 없다.

fail≥1이면 종합fail과 미검증 수를 함께 표시한다. fail=0이지만 미실행/오류/후보/미검증/stale가 남으면 미완료. 적용 가능한 검사들이 통과하고 나머지는 근거 있는 NA일 때 선언된 범위 내 pass다. 실시간 current view와 frozen report는 평가 시점을 분리한다.

## 4. 심각도와 릴리스 정책

제품 결함 심각도: P0=업무 차단·데이터 손실·권한 문제, P1=주요 사용성/접근성·복구 문제, P2=경미한 시각·문구 개선. 프로젝트 정책에서 세부 기준을 버전 관리한다. 개발 착수 우선순위는 별도로 G0/G1/G2라고 표기하여 심각도 P0와 섞지 않는다.

확인된 P0에 대한 차단 정책은 프로젝트가 선택하고 후보는 근거 검토를 요구한다. 배포 게이트 통과·검사 완료·시각 품질 승인·접근성 준수를 서로 다른 필드로 보존한다. 예외 승인이 있어도 원 검사 결과와 사유를 표시한다.

## 5. 이슈 전이

| 전이 | 선행 조건 | 남길 기록 |
| --- | --- | --- |
| Candidate pending→accepted + Issue open 생성/연결 | 사람 확인, 근거 유효 | 확인 근거·결과 ID; 이미 열린 동일 이슈가 있으면 연결 |
| open→proposed | 개선안 존재 | source/대상·제안·previewRef |
| proposed/open→applied | 실제 변경 증거 | commit/diff/작업 기록 |
| applied→awaiting-retest | 새 실행 계획 | case·baseline·비교 조건 |
| awaiting-retest→resolved | 재매칭+비교 가능+관련 검사 pass | before/after run, 측정·증거 |
| awaiting-retest→open | 같은 문제 fail | 재발/잔존 근거 |
| any unresolved→target-missing | 대상 재매칭 불가 | 후보·누락·접근 상태 |
| target-missing→retired-feature | 의도한 기능 제거 확인 | 변경 근거·범위 버전·검토자 |
| open→deferred | 보류 사유·재검토 조건 | 원 fail 유지 |

수정 제안을 거치지 않고 직접 고친 경우도 applied로 갈 수 있지만 원본 변경 근거를 요구한다. CSS 미리보기는 applied가 아니다. 제안과 수정 모두 이슈에 대한 작업 이력이며 결과를 덮어쓰지 않는다.

결정적 fail은 Candidate 없이 Issue open을 만들거나 기존 이슈에 연결할 수 있다. Candidate pending→rejected는 사유·검토자·근거를 요구하며 원 CheckResult를 pass로 바꾸지 않는다. 기각된 후보 재검토는 새 검토 revision을 만든다. Issue resolved 후 같은 기준·대상의 fail이 확인되면 open으로 재개하고 재발 run을 기록한다. deferred는 open으로 복귀할 수 있고, target-missing에서 재매칭되면 해결을 추정하지 않고 open/awaiting-retest로 복귀한다.

## 6. 재검증 조건

수정 전후 빌드는 달라야 할 수 있다. 고정할 것은 사례·역할·데이터·viewport·theme·baseline과 규칙별 관련 실행 환경이다. 의도한 변경 축은 before/after build와 변경 라이브러리 목록으로 명시한다.

조건 상이·폰트 불명·데이터 불일치·baseline 변경이면 자동 해결을 막고 비교 차이를 보여준다. 기준 변경은 별도 재평가로 기록하며 기준 완화로 해결한 것처럼 계산하지 않는다. 수동 재현도 증거가 충분하면 사용할 수 있으나 자동 재현 표시를 하지 않는다.

## 7. 보고서 필드

project/app/service/environment, screen/state/case, pattern/definition/rule, baseline/version/digest, build/환경 지문, captureRevision/범위/정제, expected/actual/delta/tolerance, 판정·심각도·현재성, 이슈·개선·재검증, 전체/계획 분모·제외·미검증, 적용 필터, 검토자/시각을 포함한다.

PNG·Markdown·JSON은 같은 reportRevision을 사용한다. 원본 샘플의 CONDITIONAL PASS는 승인 예외가 있는 범위 평가로 변환할 수 있으나 미검증을 숨기는 상태로 사용하지 않는다.

## 8. 테스트

RES-T01: 위 100/90/30 예시, 0분모, 전부 NA, 제외 전부, 실패+후보 혼재.
RES-T02: 필터·내보내기·보류·중복 실행이 분모/판정을 바꾸지 않음.
RES-T03: mapping 실패·대상 제거·불완전 캡처를 해결로 닫지 않음.
RES-T04: 수정 빌드 변경은 허용하되 통제 조건 변경은 자동 해결 차단.
RES-T05: baseline 완화와 후보 기각의 이력이 원 fail을 삭제하지 않음.
RES-T06: 새 화면 revision이 기존 pass를 stale로 만들고 과거 보고서는 그대로 유지.
