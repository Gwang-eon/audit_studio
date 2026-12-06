# 도메인 모델과 데이터 계약

버전: 0.2 / 작성일: 2026-12-05 / 상태: 구현·검증용 설계 초안

이 문서의 동작 계약은 구현 목표이며 현재 기능 통과를 뜻하지 않는다. 사용자 확정 요구와 구체 설계 제안을 구분한다. 상위 기준은 [문서 지도](../AUDIT_STUDIO_PURPOSE_AND_REQUIREMENTS.md)다.

## 1. 분리할 세 층

기준(Definition·Rule·Baseline), 범위(Project·App·Service·Screen·State·Case·Scope), 실행(Session·Capture·Run·Result)을 분리한다. Issue는 결과를 참조하는 후속 관리다. 실측에서 추론한 값은 Draft이며 자동으로 Baseline에 들어가지 않는다.

모든 식별자는 프로젝트 내부 표시 이름과 독립된 불투명 ID다. 저장 레코드는 schemaVersion, 생성/변경 시각(UTC), revision을 가진다. 숫자는 단위와 좌표계를 함께 기록하고 미측정은 null+reason으로 표현한다. 비어 있는 값이나 0으로 대체하지 않는다.

## 2. 엔터티·필수 필드·불변 조건

| 엔터티 | 필수 필드 | 불변 조건 |
| --- | --- | --- |
| Project | id, name, kind, lifecycle | backend도 앱 없이 존재 가능 |
| Repository | id, projectId, locator, paths | 로컬 경로는 서버 실행 환경 기준, 외부에 그대로 노출하지 않음 |
| App | id, projectId, kind, repositoryRef? | 프런트엔드 프레임워크는 측정 엔진과 독립 |
| Service | id, projectId, repositoryRef?, contractRef? | UI 사례가 없어도 서비스 상태·이슈 유지 |
| Environment | id, projectId, targets, authProfileRefs | 실제 비밀 값은 포함하지 않음 |
| Dependency | projectId, fromRef, toRef, kind | 공유 대상 접근은 명시적 권한 연결 필요 |
| DesignSystemVersion | id, namespace, version, digest, sources, components, tokens | 동일 버전 내용 변경 시 digest 충돌 |
| Binding | id, projectId, appId, scope, systemVersionIds, overrides, revision | 같은 범위의 모순된 최종값은 resolve 실패 |
| Baseline | id, projectId, kind, sourceRevisionRefs, ruleVersionRefs, status, approval | kind=ui는 bindingRevision, kind=api는 contractVersionRef 필수. 잠금 후 불변, 수정은 새 버전 |
| Screen | id, appId, purpose, routePattern, menuRefs, patternRefs | URL만으로 ID 생성하지 않음 |
| State | id, screenId, preconditions, transitionRecipe, completionSignal | 상태명만 있고 재현 방법이 없으면 manual-required |
| AuditCase | id, projectId, stateId 또는 serviceScenarioId, conditions, ruleRefs | UI 사례는 앱·상태, API 사례는 서비스·시나리오 참조 |
| ScopeVersion | id, projectId, caseRefs, expectedObligations, exclusions | 실행 결과 때문에 분모를 줄이지 않음 |
| Session | id, projectId, appId/serviceId, environmentId, epoch, capabilities | 수집 연속성 상실·권한 변경에 epoch 증가. Studio SSE만 재접속하면 유지(05 §6) |
| Capture | id, context, revision, artifacts, geometry, coverage, stability | 이미지·기하 정보가 같은 revision을 가리킴 |
| Run | id, scopeVersionId, baselineId, plan, status, buildRefs, environmentFingerprint | 시작 시 조건 잠금, 단계별 상태 영속화 |
| CheckResult | obligationId, runId, captureId?, ruleRef, status, evidenceRefs, freshness | 결과 없음·수집 불가도 상태로 보존 |
| Issue | id, projectId, originResultId, ruleRef, targetKey, lifecycle, history | 과거 근거를 덮어쓰지 않음 |
| ReviewCandidate | id, projectId, resultRef, disposition, reviewer?, reason?, evidenceRefs | pending/accepted/rejected. accepted 시 Issue 생성/연결, 기각 이력 보존 |

App.repositoryRef는 선택 필드다. 배포 URL만 접근 가능한 외부 앱도 등록하며 소스 기반 검사는 capability 부족으로 남긴다. API Baseline은 디자인 시스템을 요구하지 않는다. API evidence는 UI Capture와 별도 계약으로 개발하고 R3 공개 전 스키마·정상/오류 fixture를 완성한다.

## 3. 정의와 인스턴스

Definition은 slot tree와 허용 variant/state를 갖는다. ElementInstance는 captureId, definitionRef, instanceKey, DOM locator 후보, mappingStatus, parentId, logicalOwnerId, frameId, scrollContextId, geometryRef를 가진다.

`mappingStatus = exact / confirmed / ambiguous / unmatched / inaccessible`. DOM 경로는 근거이며 영속 키가 아니다. 행 순서 변경에도 같은 레코드 키를 재매칭한다. 민감한 키는 프로젝트별 불투명 키로 치환하고 비식별화 방식·버전을 보존한다.

필수 슬롯이 없으면 예상 obligation을 대상으로 검사한다. 캡처가 완전하고 존재 조건이 true이면 fail, 프레임 미접근·범위 밖이면 unverified, 적용 조건이 false이면 not-applicable이다.

## 4. 디자인 기준 해석

입력: projectId, appId, 화면 범위, bindingRevision, theme/density/locale/viewport, ruleVersion.

순서: 명시된 시스템 버전 선택 → 토큰 alias 해석 → 허용된 프로젝트 override → 범위별 예외 → 적용 조건 → 충돌 검사 → baseline 생성. 시스템 간 자동 우선순위는 두지 않는다. 같은 속성에 서로 다른 필수값이 생기면 `BASELINE_CONFLICT`로 잠금을 막는다.

예외는 ruleId·scope·reason·reviewer·expiry/재검토 조건을 가진다. 예외는 필수 정책 자체를 삭제하지 않으며 충돌은 UI에 노출한다. 토큰 alias cycle, unresolved token, 다른 프로젝트 참조는 유효성 오류다.

Lucian과 별도 디자인 시스템이 공존하면 namespace와 scope를 기록한다. UI에 유효 기준과 최종값의 원본 출처를 표시한다. 현재 대상의 computed style을 baseline 기대값으로 재사용하지 않는다.

## 5. 실행 조건과 비교 키

통제 키: project/app/environment, case/state/role/data seed, viewport/DPR/zoom, theme/density/locale/timezone, baseline/rules, 필요한 브라우저·폰트 조건. buildBefore/buildAfter는 의도한 변경 축이며 같은 값일 필요가 없다.

지문을 얻을 수 없는 항목은 unknown이다. 필요한 지문이 unknown이면 ‘동일 조건 검증’으로 확정하지 않는다. 라이브러리 버전 변경을 수정 대상으로 허용할 경우 변경 범위를 명시하고, 규칙 기준 버전까지 바뀌면 기준 변경 재평가로 분류한다.

## 6. 수집 계약

[Capture JSON Schema](contracts/capture.schema.json)와 [예시](examples/capture.valid.json)는 첫 실행 가능한 계약 초안이다. 이 버전은 기본 rect 기반 수집을 중심으로 하며 quad·transform·zoom은 선택 필드다. 필요한 변환이 없는 복합 좌표 관계는 미검증으로 남긴다. backend API 증거와 전체 font/style 세부 스키마는 후속 계약이다. 다음 조건은 스키마 밖의 의미 검증기로 확인한다.

- session의 project/app/environment와 context 일치; 기준 버전·epoch 일치.
- frame/scrollContext/parent 참조가 같은 capture 안에서 유효; 순환 부모 관계 거부.
- 요소 키·artifact ID 중복 금지; 이미지와 geometry revision 일치.
- coverage가 partial이면 미수집 영역을 설명; 완전 상태를 임의 추정하지 않음.
- 정제되지 않은 증거는 저장 정책에 따라 거부; 원본 자격증명을 payload에 넣지 않음.

하나의 UI Capture는 루트 frame 1개와 그 하위 frame을 가진다. DOM parent는 같은 frame 내부이며 frame 경계를 넘는 소유 관계는 logicalOwner 참조로 따로 저장한다. 접근 불가 대상은 `rect=null, geometryUnavailableReason`으로 기록하고 좌표 0을 만들어 채우지 않는다. 0.2 계약은 inaccessible의 rect를 null로 제한한다. 접근 가능한 iframe 호스트의 외곽 rect는 별도 호스트 요소로 저장할 수 있지만 내부 요소의 실측으로 대체하지 않는다.

coverage.completeness는 선언한 extent의 수집 완전성이다. viewport가 complete여도 document·다른 상태가 complete인 것은 아니다. renderedKeys는 레코드 키이고 element instanceKey와 다른 도메인이다. 매핑 테이블 없이 둘의 문자열 일치로 수집 범위를 추정하지 않는다.

Schema 통과는 보안·측정 정확도·프로젝트 권한 통과가 아니다. `schemaVersion`이 지원 범위 밖이면 명시적 unsupported-version 오류를 반환한다.

## 7. 버전·삭제·복구

공유 라이브러리 원본과 프로젝트별 baseline은 별도 저장한다. 업데이트는 새 baseline을 만들고 해당 프로젝트가 채택한 뒤 새 실행에 적용한다. 과거 실행은 당시 digest를 유지한다.

프로젝트 보관은 실행 중지·목록 숨김이며 삭제와 다르다. 삭제는 증거/개인정보 보존 정책, 외부 티켓 연결과 세션 종료를 함께 처리한다. 내용 해시가 같은 파일이라도 접근 권한은 프로젝트마다 검사한다.

동시 편집은 revision 또는 ETag로 검출한다. conflict 시 서버 최신본과 사용자의 변경안을 반환하고 자동 last-write-wins를 하지 않는다.

## 8. 계약 검증

DATA-T01: 프로젝트 A의 appId를 B의 세션에서 제출하면 거부.
DATA-T02: 같은 capture의 이미지 revision만 다르면 미일치 오류.
DATA-T03: 없는 부모·순환 부모·중복 인스턴스 키를 거부.
DATA-T04: 초안 기준으로 실행하면 candidate만 만들고 pass/fail을 생성하지 않음.
DATA-T05: 미측정 null과 실측 0을 구분; 부분 캡처의 예상 검사를 남김.
DATA-T06: 같은 baseline ID를 수정하려 하면 거부; 새 버전 생성은 허용.
DATA-T07: 백엔드 사례에 UI 필드 없이 서비스 계약 검사 등록 가능.
