# 미해결 문제의 적합성 검증과 해결 작업

버전: 0.1 / 작성일: 2026-12-05 / 상태: 문제 재분류·해결안 일부 모델 검증, 앱 수정 아님

[기존 원장](13-spec-review-and-findings.md) · [적대적 검증](16-adversarial-assessment.md) · [공개 계획](14-release-roadmap.md)

## 1. 문제 정의를 먼저 검증한다

‘문서가 없다’를 자동으로 제품 결함으로 취급하지 않는다. 실패 가능성이 있는 업무, 현재 증거, 다른 설명, 최소 해결 범위, 실행 검증 방법을 함께 요구한다. 미해결을 계획표에 옮긴 것만으로 해결 처리하지 않는다.

| 기존 주장 | 반증·범위 확인 | 판단 | 개선한 문제 정의 |
| --- | --- | --- | --- |
| RV-15 전체 API/증거/LLM 계약이 필요 | LLM을 제공하지 않는 R1에 LLM schema를 강제할 이유 없음. 현재 수집 API는 잘못된 이미지/판정도 수용함 | 실제 문제이나 한 건으로 너무 넓음 | 공개 기능의 신뢰 경계별 계약과 정상/반례를 나누어 구현·검증 |
| RV-16 128종·28패턴 규칙/fixture 부족 | 등록 수=검사 가능 수가 아님. 모든 조합의 전수 검사는 유한한 지원 범위를 먼저 선언해야 가능 | 전체 지원 주장의 차단 요인; R1 전체 차단은 부적합 | 지원 variant/state/환경별 capability와 검증 성적을 연결 |
| RV-01~14는 문서 수정했으므로 해결 | 현재 verdict/compare/ingestion은 새 명세를 구현하지 않음 | 제품 해결로 해석하면 부적합 | 명세 반영과 런타임 반영을 별도 상태로 유지; ADV 사례로 공개 gate 보강 |
| localhost API의 token 반환은 곧 외부 침입 | 이 프로젝트는 로컬 사용자 bootstrap을 허용하며 외부 Origin 거부는 통과 | 원격 공격 확인으로 표현하면 부적합 | 공유 서버 profile에서 쓸 수 없는 인증 모델로 분류 |
| 28개 패턴에 해당하지 않으면 잘못된 UI | 실제 업무가 다른 구성일 수 있음 | 범용 제품의 전제로 부적합 | custom/composite 패턴 등록과 미매핑 상태 허용; 억지 분류 금지 |

## 2. RV-15를 계약 단위로 분해

| 작업 ID·담당 역할 | 단계·의존성 | 해결 산출물 | 완료를 증명할 반례 | 현재 상태 |
| --- | --- | --- | --- | --- |
| CON-01 백엔드/연결 | R1, Capture 0.2 | 수집 요청·서버 검증 이미지 manifest·규칙 결과 schema·서버 기준 재판정 | 조작 status/expected, 가짜 PNG, 다른 capture/revision, 음수 크기 거부 | PNG 디코딩·크기/해시·승인 규칙 재판정 endpoint 반영; 전체 Capture 0.2/revision/정제 통합은 미완료 |
| CON-02 백엔드/엔진 | R1, baseline/scope | Project/App/Environment/Binding/Baseline/Scope/Issue/Candidate API 계약, 원자적 저장·검토 전이 | 참조 혼입, 중복·충돌, source 없는 해결, 데이터 유실 | 설계만 있음; 기계 계약/실제 통합 미완료 |
| CON-03 연결/백엔드 | R2, CON-01/02 | event envelope·typed payload·producer sequence·SSE cursor·복구 계약 | 중복/gap/재생/연속성 단절/지연 완료 | prose·테스트 계획 있음; schema/실제 스트림 미완료 |
| CON-04 백엔드/QA | R3-B | ServiceScenario·api Baseline·request/response 증거·권한 계약 | UI 필드 없이 동작, 변경 요청 허용 범위, 비밀 정제, 재시도 부작용 | 미완료 |
| CON-05 LLM/QA | R3-C | skill/provider 입출력·도구 권한·출력 검증·비용 제한 | 가짜 증거·조작된 페이지 지시·stale 출력·외부 호출 금지 | 미완료 |
| CON-06 운영/백엔드 | R4 공유 서버 profile | principal/role/project ACL·artifact 접근·quota·retention·migration | 익명 read, 다른 사용자 자원, 복구/삭제/멱등 만료 | 미완료; shared profile 시작 거부 반영, 로컬 token으로 대체 불가 |

CON-01 파일: [이미지 manifest](contracts/evidence-image.schema.json), [결과](contracts/check-result.schema.json), [이미지 합성 예제](examples/evidence-image.synthetic.json), [결과 합성 예제](examples/check-result.synthetic.json). 결과 계약은 수치 비교 중심 부분집합이며 글꼴·interaction·API 결과 전체 계약은 아니다. 이미지 예제는 pending·합성 해시로 실제 공개 가능한 근거가 아니다.

스키마를 권위 있는 원본으로 두고 API 문서·클라이언트 타입을 생성하는 방향을 권장한다. OpenAPI 문서와 프런트엔드 타입을 독립 수작업으로 유지하여 다시 불일치시키지 않는다. schema 통과 뒤에도 권한·참조·현재성·원본 바이트·정제 정책 검증이 필요하다.

## 3. 해결안 검증과 한계

| 방안 | 반례와 정상 사례 | 얻은 근거 | 아직 해결하지 못한 것 |
| --- | --- | --- | --- |
| 닫힌 상태 집합·고정 obligation 집계 | unknown/error/stale/중복/누락/전부 NA/정상 PASS | SOL-01~09 | 실제 Run/Scope 조회·권한·저장 통합 |
| 업무 키·환경 지문으로 재검증 | 다른 프로젝트·행·기준·viewport·unknown role vs 정상 수정 | SOL-10~15, 33~34 | 업무 키 확보·가상 행 재매칭·전체 환경 수집 |
| 서버 승인 규칙으로 재판정 | 수집 expected=8/status=pass, 승인 expected=16; 정상·단위/NaN/허용오차 오류 | SOL-16~20, 31~32 | 수집 actual 자체가 거짓인 경우의 진실성 보장 |
| 바이트·디코딩·좌표 연결 | 유효 PNG/DPR2, 가짜 signature, hash/크기/프로젝트 불일치, 픽셀 상한 | SOL-21~27 | 실제 캡처의 시간 일치·색상·마스킹 품질 |
| 승인 경로 canonicalization | 정상 파일, 외부 symlink, 명시 허용 workspace root | SOL-28~30 | 검사 후 파일 교체 경쟁(TOCTOU), 실제 패키지 importer 통합 |

[실행 모델](contracts/validate_resolution_models.py)은 Python 3와 Pillow가 필요하며, 34개 사례에서 기대 결과와 일치했다. 앱의 기존 실패 10개를 고친 결과가 아니다. 해결안을 먼저 시험한 근거이며 실제 모듈 반영 뒤 같은 ADV 사례·기존 테스트·실제 프로젝트로 재검증해야 한다. 외부 인증 문제는 이 모델로 해결됐다고 주장하지 않는다.

## 4. RV-16 해결: 검증 단위를 바꾼다

컴포넌트 이름 하나 대신 `(definitionVersion, variant, state, breakpoint/density/theme, capability, ruleVersion)`를 지원 단위로 둔다. 패턴은 레이아웃 이름 대신 업무 전이와 관계 규칙을 함께 묶는다. 각 단위에는 출처, 승인 기대값, 조건부 슬롯, 정상 fixture, 결함 fixture, 기대 결과, 실제 증거가 필요하다.

1. R1 allowlist의 ListRow/Field/Input/Button/Icon/Table/Drawer와 PAT-01/07/11을 먼저 완결한다. 핵심 조합은 별도 기준표로 고정한다.
2. 상태 축을 동등 클래스로 묶되 disabled+loading, 오류+잔존 데이터, 긴 텍스트+좁은 폭처럼 실패 위험이 큰 조합은 별도로 검사한다.
3. 규칙 작성에 사용한 샘플과 검출 평가용 샘플을 분리한다. 같은 생성 코드가 만든 기준값과 실제값을 비교해 둘의 같은 오류를 통과시키지 않는다.
4. 조건부 구성 없는 정상 화면과 미지원 화면을 반드시 포함한다. 미매핑을 결함으로 강제하지 않는다.
5. 28개·128종 목표는 유지한다. 단순 이름 등록·렌더 성공·rule 작성·실제 검증을 각각 다른 열로 공개한다. 모든 화면·상태 전수 검증으로 확대 해석하지 않는다.

담당 역할은 엔진/UX/QA이며 실제 assignee와 실제 외부 파일럿은 미선정이다. 인벤토리만 있으므로 이 작업은 미해결이다. 다음 실행 단위는 R0-03의 allowlist와 R1-03의 정상/결함 fixture다.

## 5. 미해결 종료 조건

문제별 `definition-validity, proposed-remedy, model-evidence, runtime-evidence, release-blocker`를 별도 기록한다. 원인이 확인된 문제도 해결안이 실패하면 다른 방안을 검토한다. 신뢰 경계·기준·범위·좌표 계약 변경은 영향 문서와 공개 계획을 재검토한다. 현재 제품 수정·공개 gate는 통과하지 않았다.

## 6. 후속 구현과 남은 조건

[19 구현 기록](19-remediation-implementation.md)에 실제 반영·검사 범위를 분리했다. CON-01 일부와 보수적 판정·비교·import 경계를 수정했으며 전체 도메인·revision·정제·실시간 계약은 미완료다. 독립 모델의 통과와 제품 통합 통과를 구분한다. R1 공개 gate는 계속 열려 있다.
