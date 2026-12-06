# 검증 계획과 레퍼런스 요구사항 추적

버전: 0.2 / 작성일: 2026-12-05 / 상태: 계획 및 문서 계약 검증

[문서 지도](../AUDIT_STUDIO_PURPOSE_AND_REQUIREMENTS.md)

## 1. 판정 원칙

문서 작성, schema 검사, 코드 빌드, 브라우저 측정, 실제 업무 검증은 서로 다른 증거다. 이 문서의 대응표는 요구사항의 위치를 찾기 위한 것이며 실제 검사 통과표가 아니다. 전체 요구사항의 수용/변경/보류 이유와 구현·검증 상태를 분리한다.

테스트 결과는 testId, specVersion, fixture/build/baseline, 환경 지문, steps, expected/actual, evidenceIds, 결과·실행자·시각을 포함한다. ‘계획’ 상태의 항목을 pass로 집계하지 않는다.

## 2. 검증 묶음

| 묶음 | ID | 검증 대상 | 필요한 증거 | 현재 상태 |
| --- | --- | --- | --- | --- |
| Studio 화면 | UI-T01~08 | 메뉴·입력·상태·키보드·시각 품질 | 실제 조작 기록·각 상태 캡처·마크업 검사 | 미실행 |
| 데이터 | DATA-T01~07 | 경계·버전·참조·누락 | schema+서비스 의미/권한 검사 | schema 예시 일부만 실행 |
| 패턴 | PAT-T01~28 | 28개 패턴의 정상/결함·상태 전이 | 화면·데이터 키·전이 전후 증거 | 미실행 |
| Lucian | CMP-T01~07 | 핵심 구성요소·토큰·변형 | 정상·의도 결함 fixture, 픽셀/DOM/사람 검토 | 미실행 |
| 실시간 | LIVE-T01~10 | 변경·지연·순서·재연결·격리 | 이벤트 타임라인·리소스·UI 결과 | 미실행 |
| 캔버스 | CAN-T01~12 | 좌표·범위·이동/접기 패널·내보내기 | 수학/geometry/실제 화면·출력 | 좌표·패널 기하 예시만 실행 |
| 규칙·LLM | RULE-T01~03, LLM-T01~04 | 조건·근거·출력·실패 정책 | 정답 세트·구조화 결과·오류 기록 | 미실행 |
| 판정·재검증 | RES-T01~06 | 분모·상태·수정·소실 | 상태 전이·before/after 결과 | 집계 산술 예시만 실행 |
| 백엔드 | API-T01~08 | 권한·멱등·복구·작업·보호 | API/프로세스 중단/저장 복구 증거 | 미실행 |

## 3. 정답 세트와 수용 기준

정상과 결함을 같은 조건에서 비교한다. 간격 ±2/4/8px, 잘못된 아이콘·타입·개수·순서, 일부 반복 행만 이탈, dirty 유실, API 실패 복구, 포커스 가림, 잘못된 레이어, 토큰 출처 위반을 주입한다. 의도된 변형과 접근 불가 상태는 결함과 따로 표시한다.

검출 정밀도=TP/(TP+FP), 재현율=TP/(TP+FN), 측정 반복 편차, 재매칭 정확도, 미검증 분류 정확도, 완료 시간·리소스·비용을 기록한다. 모든 핵심 fixture의 필수 불변 조건은 통과해야 다음 단계로 간다. 전체 정밀도 목표는 파일럿으로 설정 후 별도 사례로 검증하며 성적에 맞춰 임계값을 내려 완료 처리하지 않는다.

대표 실제 프로젝트 1개와 서로 다른 디자인 시스템·기술 구성의 두 번째 프로젝트를 사용한다. Studio 자체 검수는 UI 품질 확인에 필요하지만 외부 범용성의 대체 증거가 아니다. 지원되지 않는 패턴·컴포넌트·권한·frame은 능력표와 분모에 남긴다.

## 4. 문서 계약 검증 실행

Python 3와 `jsonschema`(Draft 2020-12 지원)가 있는 환경에서:

```sh
python3 docs/specs/contracts/validate_examples.py
```

이 명령은 합성 capture 26개, 집계 산술, 캔버스 역변환 예시를 확인한다. 예시의 artifact 해시는 합성값이며 실제 이미지 파일의 해시가 아니다. 실제 애플리케이션·브라우저·실시간 성능은 검사하지 않는다. 스키마는 transport shape, 검증기는 context/revision/참조 등 일부 의미 조건을 검증한다.

2026-12-05 로컬 실행 결과: 14개 계약 사례와 집계·좌표 산술 통과. 문서 구조 검사에서는 상세 문서 12개·상위 지도·이전판의 로컬 링크 402개, 28개 패턴/검증 ID, 원본 추적 117행을 확인했다. 기존 참조 자료 5개의 해시는 보존됐다. 이 기록은 아래 제품 테스트의 미실행 상태를 변경하지 않는다.

동일 날짜의 반복 검토 후 Capture 0.2로 개정하고 12개 반례/정상 변형을 추가하여 총 26개가 통과했다. 이전 14개·402링크 기록은 이전판 검사 결과다. 발견·개선·미해결은 [13 원장](13-spec-review-and-findings.md), 단계별 수용 기준은 [14 공개 계획](14-release-roadmap.md)을 참조한다. 문서 구조 재검사는 `python3 docs/specs/contracts/validate_docs.py`로 실행한다.

### 4.1 적대적 검증과 해결안의 실행 기록

| 명령 | 실제 결과 | 해석 |
| --- | --- | --- |
| `npm test` | 기존 15개 통과 | 기존 계약 회귀; 새 명세 전체 수용 아님 |
| `node docs/specs/contracts/adversarial_current.mjs docs/specs/evidence/adversarial-current.json` | 기대 조건 10건 FAIL, 대조군 3건 PASS; exit 1 | 실제 모듈/HTTP handler 합성 입력, 원시 근거 16 참조 |
| `python3 docs/specs/contracts/validate_boundary_contracts.py` | 12개 통과 | 이미지/수치 결과 shape만 검증 |
| `python3 docs/specs/contracts/validate_resolution_models.py docs/specs/evidence/resolution-models.json` | 34개 통과 | 해결안 독립 모델, 제품 반영 아님 |
| `python3 docs/specs/contracts/validate_panel_geometry.py` | assertion 6개 통과 | 이동 패널 기하 예시, 실제 UI/키보드 미검증 |

실패를 수용 상태로 바꾸지 않는다. 16의 현재 결함/전환 공백은 제품 수정 뒤 같은 사례로 재검증하고, 18의 패널은 실제 마크업·브라우저·사용성 증거가 있어야 수용한다. 전체 검증 계획의 ‘미실행’은 각 항목 전체 수용 성적을 의미하며 위의 제한된 부분 실험을 숨기는 표현이 아니다.

### 4.2 후속 코드 수정과 검증 대상 정정

이전 Studio 자체 390×844 검사는 사용자가 요구한 모바일 **대상** 검수의 증거가 아니다. 상단이 캔버스를 과도하게 차지한 결과도 수용하지 않았다. 해당 이미지·결과는 `output/playwright/rejected-header-layout/`에 보존하며 승인 근거에서 제외한다.

후속 검사는 Studio를 1440×1000/1280×900으로 유지하고, 상단 96px·캔버스 점유율·툴바 overflow를 측정한다. UI로 대상 viewport 390×844를 지정해 재수집하고 저장된 viewport, DOM 메뉴 전환, 카드 재배치를 확인한다. 단순 이미지 축소를 모바일 렌더링으로 인정하지 않는다. 긴 문서 하단 접근·표시 배율·overlay 크기와 이동/접기 패널은 별도 확인한다.

`npm test` 22건과 실제 모듈/handler 적대적 재검사 13건은 통과했다. UI 실행 결과·스크린샷·아직 미검증인 범위는 [19 구현 기록](19-remediation-implementation.md)을 따른다. 자동 접근성 검사와 기능 회귀를 시각 품질·업무 사용성 승인으로 치환하지 않는다.

## 5. 원본 가이드의 개별 항목 추적

원본: [saas_ui_ux_v2.md](../reference/saas_ui_ux_v2.md). 아래 원문 항목은 출처의 목록·표 행·본문을 순서대로 등록했다. 규칙 출처로서 추적하되 모든 문장을 외부 표준으로 승격하지 않는다. 보고서 코드 블록은 별도 REF-REPORT로 묶었다.

- 수치·브레이크포인트·토큰 사용 정책: Lucian/프로젝트 baseline에 맞춰 채택·변경 이유를 기록한다.
- DTCG 3계층 강제·OKLCH 자동 대비 보존 주장: 원문 그대로 표준 규칙으로 채택하지 않는다. 구조 정책과 실제 대비 검사를 분리한다.
- WCAG 항목: 적용 조건·예외·평가 방법을 표준 원문으로 확인한 후 규칙에 반영한다. 단순 크기 후보를 확정 위반으로 변환하지 않는다.
- P0/P1/P2: 원본의 결함 심각도다. 개발 순서는 G0/G1/G2로 분리한다.

| 참조 ID | 원본 위치 | 원문 요구·설명 | 상세 명세·검증 연결 | 처리 상태 |
| --- | --- | --- | --- | --- |
| REF-001 | 3행 | 본 문서는 고밀도 데이터 처리, 다단계 워크플로우, 복잡한 권한(RBAC) 구조를 가진 **엔터프라이즈 SaaS 플랫폼**의 UI/UX 설계 표준이자, 디자인 시안(Figma)·프론트엔드 코드·QA 검수 및 AI 에이전트 자동 검증에 즉시 적용할 수 있는 **2025~2026 최신 표준 반영 실행형 검증 가이드**입니다. | [제품 범위](01-product-and-screen-spec.md) / UI-T01~08 | 추적 등록·실행 미검증 |
| REF-002 | 9행 | 사용자가 화면 진입 후 **3초 이내에 핵심 상태를 파악**하고 다음 액션을 결정할 수 있도록 4단계로 정보의 우선순위를 구조화합니다. | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-003 | 13행 | **Level 1 (핵심 지표)** / KPI 요약, 장애/경고 알림, 최상위 액션 버튼 / 가장 큰 타이포그래피, 고대비 컬러, 명확한 상태 배지 / 화면 최상단 (Summary Bar / Header) | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-004 | 14행 | **Level 2 (탐색 및 필터)** / 데이터 조회 조건, 탭 전환, 검색, 일괄 작업 / 고정 영역(Sticky), 일관된 컨트롤 높이(`32px`~`36px`) / 상단 툴바 / 좌측 사이드 패널 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-005 | 15행 | **Level 3 (상세 데이터)** / 데이터 그리드(테이블), 차트, 칸반 보드, 로그 목록 / 가독성 중심의 행 간격, 숫자 우측 정렬 / 메인 워크스페이스 (중앙 영역) | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-006 | 16행 | **Level 4 (메타 및 보조)** / 생성일시, 수정자 ID, 툴팁, 감사 로그(Audit Trail) / Muted 컬러(Gray 계열), 축소된 폰트 크기 / 테이블 하단, 우측 드로어(Drawer), 호버 영역 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-007 | 19행 | 표준 폰트 스케일:** Page Title(`20px`~`24px`, Bold) / Section Title(`16px`, SemiBold) / Body & Table Cell(`13px`~`14px`, Regular) / Meta & Caption(`11px`~`12px`, Medium). | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 출처·예외 검토 후 규칙화 |
| REF-008 | 20행 | 고정폭 숫자 (Tabular Nums):** 금액, 수량, 퍼센트, 타임스탬프 등 비교가 필요한 모든 수치에는 반드시 `font-variant-numeric: tabular-nums;`를 적용하고 테이블 내 **우측 정렬**합니다. | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-009 | 21행 | 포맷 통일:** 날짜는 `YYYY-MM-DD HH:mm` (ISO 8601 기반), 통화는 천 단위 콤마 및 통화 기호 고정, 결측값은 빈칸 대신 대시(`-`)로 표기합니다. | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-010 | 24행 | 3계층 토큰 아키텍처:** 벤더 중립 표준(W3C Design Tokens Format)에 따라 `Primitive(원시값) → Semantic(의미/역할) → Component(컴포넌트 전용)` 3계층 참조 구조를 유지하며, 코드 내 하드코딩된 Hex/픽셀 값을 금지합니다. | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 출처·예외 검토 후 규칙화 |
| REF-011 | 25행 | OKLCH / P3 색 공간 & 멀티 모드:** 지각적 명도 균일성이 높은 **`OKLCH`** 색 공간을 기준으로 팔레트를 설계하여, 라이트·다크·고대비(High-Contrast) 모드 전환 시 명도 대비가 자동 보존되도록 검증합니다. | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 출처·예외 검토 후 규칙화 |
| REF-012 | 26행 | 색각 이상 대응:** 상태(정상/경고/장애/대기)를 컬러만으로 구분하지 않고 반드시 **아이콘 또는 텍스트 라벨**을 병기합니다. | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-013 | 29행 | 명도 대비:** 일반 텍스트 최소 **4.5:1**, 대형 텍스트 및 UI 컨트롤 경계선 **3:1 이상** 유지. | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-014 | 30행 | 2.5.8 최소 타겟 크기 (Target Size):** 테이블 내 아이콘 버튼, 체크박스, 닫기(`x`) 버튼 등 모든 인터랙티브 요소의 실제 클릭 영역(Hit Area)은 최소 **`24×24 CSS px`** 이상을 확보해야 합니다. | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 출처·예외 검토 후 규칙화 |
| REF-015 | 31행 | 2.4.11 포커스 가림 금지 (Focus Not Obscured):** 키보드 `Tab` 탐색 시 포커스된 요소가 `Sticky Header`, 고정 테이블 헤더, 하단 푸터 뒤에 가려지지 않도록 `scroll-margin-top`을 적용하고, `:focus-visible` 외곽선을 명확히 노출합니다. | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-016 | 32행 | 3.3.7 중복 입력 금지 (Redundant Entry):** 동일 세션의 다단계 Wizard나 폼에서 사용자가 이미 입력한 정보를 다시 입력하게 해서는 안 됩니다. | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-017 | 38행 | 엔터프라이즈 화면의 최상단 영역은 **위치 인지(Orientation) → 제목 확인(Identification) → 범위 전환(Scope) → 핵심 실행(Action)**의 순서로 시선이 흐르도록 배치합니다. | [화면 명세](01-product-and-screen-spec.md), [컴포넌트](04-lucian-components-and-redlines.md) / UI-T01~08, CMP-T05~06 | 추적 등록·실행 미검증 |
| REF-018 | 41행 | 1. **브레드크럼 (Breadcrumb):** 최상단 좌측 배치. 현재 깊이가 **3단계(3-Depth) 이상**일 때만 노출하며, 4단계 초과 시 중간 경로를 `...`으로 축약(Truncation)합니다. | [화면 명세](01-product-and-screen-spec.md), [컴포넌트](04-lucian-components-and-redlines.md) / UI-T01~08, CMP-T05~06 | 추적 등록·실행 미검증 |
| REF-019 | 42행 | 2. **페이지 타이틀 (Page Title) & 메타 배지:** 브레드크럼 바로 아래 좌측 배치. 우측에 상태 배지(`운영중`), 총 건수(`1,240`), 즐겨찾기 아이콘을 인라인 배치합니다. 타이틀이 길어질 경우 CTA 영역을 침범하지 않도록 `min-width: 0`과 말줄임(`ellipsis`)을 적용합니다. | [화면 명세](01-product-and-screen-spec.md), [컴포넌트](04-lucian-components-and-redlines.md) / UI-T01~08, CMP-T05~06 | 추적 등록·실행 미검증 |
| REF-020 | 43행 | 3. **페이지 네비게이션 (In-Page Tabs):** 타이틀 영역 하단에 밑줄(Underline) 형태의 탭으로 배치하여 동일 리소스의 하위 뷰(`개요`, `멤버 및 권한`, `감사 로그`, `설정`)를 전환합니다. | [화면 명세](01-product-and-screen-spec.md), [컴포넌트](04-lucian-components-and-redlines.md) / UI-T01~08, CMP-T05~06 | 추적 등록·실행 미검증 |
| REF-021 | 44행 | 4. **헤더 높이 제한:** 탭을 포함한 바디 헤더 전체 높이는 뷰포트 침식을 막기 위해 **`120px` 이하**(탭 미포함 시 `72px` 이하)로 유지합니다. | [화면 명세](01-product-and-screen-spec.md), [컴포넌트](04-lucian-components-and-redlines.md) / UI-T01~08, CMP-T05~06 | Lucian/프로젝트 수치 매핑 필요 |
| REF-022 | 47행 | Primary CTA (최대 1개):** 페이지 헤더 우측 끝에 배치. 화면 전체에서 가장 강조된 Solid 버튼으로 해당 페이지의 핵심 생성/저장 액션을 담당합니다. | [화면 명세](01-product-and-screen-spec.md), [컴포넌트](04-lucian-components-and-redlines.md) / UI-T01~08, CMP-T05~06 | 추적 등록·실행 미검증 |
| REF-023 | 48행 | Secondary CTA (최대 2개):** Primary CTA의 **바로 좌측**에 배치. Outlined 또는 Ghost 스타일을 사용합니다. | [화면 명세](01-product-and-screen-spec.md), [컴포넌트](04-lucian-components-and-redlines.md) / UI-T01~08, CMP-T05~06 | 추적 등록·실행 미검증 |
| REF-024 | 49행 | 오버플로우 메뉴 (`...` More Menu):** 보조 액션이 3개 이상일 경우 `...` 드롭다운으로 수납하며, 파괴적 액션(삭제, 초기화)은 메뉴 최하단에 구분선(`Divider`)과 위험 컬러(Red)로 분리합니다. | [화면 명세](01-product-and-screen-spec.md), [컴포넌트](04-lucian-components-and-redlines.md) / UI-T01~08, CMP-T05~06 | 추적 등록·실행 미검증 |
| REF-025 | 50행 | Contextual / Bulk CTA:** 테이블 행 선택 시 활성화되는 일괄 액션은 페이지 헤더가 아닌 **테이블 상단 툴바(Action Bar)** 또는 하단 플로팅 바(Floating Selection Bar)에 배치합니다. | [화면 명세](01-product-and-screen-spec.md), [컴포넌트](04-lucian-components-and-redlines.md) / UI-T01~08, CMP-T05~06 | 추적 등록·실행 미검증 |
| REF-026 | 51행 | Form / Detail 하단 액션:** 생성·수정 폼이나 드로어에서는 **하단 고정 푸터(Sticky Footer)** 우측에 `[취소]`(좌) + `[저장]`(우) 순서로 배치합니다. | [화면 명세](01-product-and-screen-spec.md), [컴포넌트](04-lucian-components-and-redlines.md) / UI-T01~08, CMP-T05~06 | 추적 등록·실행 미검증 |
| REF-027 | 54행 | 키보드 퍼스트 탐색:** 3-Depth 이상 계층 메뉴가 확장되는 엔터프라이즈 환경에서는 전역 단축키 `Cmd/Ctrl + K`로 호출되는 Command Palette를 기본 탑재합니다. | [화면 명세](01-product-and-screen-spec.md), [컴포넌트](04-lucian-components-and-redlines.md) / UI-T01~08, CMP-T05~06 | 추적 등록·실행 미검증 |
| REF-028 | 55행 | 액션 직접 실행:** 단순 페이지 검색을 넘어, 3클릭 이상 소요되는 핵심 업무(예: `사용자 초대`, `CSV 내보내기`, `테넌트 전환`, `다크모드 토글`)를 오타 허용 검색(Fuzzy Search)으로 즉시 실행할 수 있어야 합니다. | [화면 명세](01-product-and-screen-spec.md), [컴포넌트](04-lucian-components-and-redlines.md) / UI-T01~08, CMP-T05~06 | 추적 등록·실행 미검증 |
| REF-029 | 61행 | 데이터 관계(`1:1`, `1:N`, `1:N:M`, `N:M`, `Tree`)와 패널 분할 방식에 따라 엔터프라이즈 화면을 **5대 기능군 · 28종 패턴**으로 표준화합니다. | [패턴](03-screen-patterns.md), [캔버스](06-canvas-and-evidence.md) / PAT-T13~18, CAN-T01~08 | 추적 등록·실행 미검증 |
| REF-030 | 66행 | **01** / **Basic List** / 상단 검색 바 + 100% Data Grid / 일반 마스터 조회, 주문·전표 목록 / 서버 페이징, 다중 정렬, 컬럼 고정 | [패턴 PAT-01](03-screen-patterns.md) / PAT-T01 | 추적 등록·실행 미검증 |
| REF-031 | 67행 | **02** / **Card / Gallery List** / 필터 바 + 반응형 다단 카드 그리드 / 템플릿, 자산, 미디어, 프로젝트 목록 / 카드 높이 정렬(Subgrid), 핵심 지표 3개 이하 제한 | [패턴 PAT-02](03-screen-patterns.md) / PAT-T02 | 추적 등록·실행 미검증 |
| REF-032 | 68행 | **03** / **Inline Expandable List** / 행 클릭 시 하단 아코디언 서브 그리드 전개 (1:N 경량) / 배송 이력, 결제 상세 항목 간이 확인 / 서브 테이블 5~6컬럼 이하, 다중 행 확장 정책 | [패턴 PAT-03](03-screen-patterns.md) / PAT-T03 | 추적 등록·실행 미검증 |
| REF-033 | 69행 | **04** / **Worklist / Inbox** / 상태 카운트 탭 + 액션 중심 처리 목록 / 승인 대기함, 미처리 티켓, 이상 알림 / 행 단위 즉시 완료·위임 액션, 처리 후 자동 갱신 | [패턴 PAT-04](03-screen-patterns.md) / PAT-T04 | 추적 등록·실행 미검증 |
| REF-034 | 70행 | **05** / **Multi-View / Grouped List** / 동일 데이터셋의 뷰 전환(Table/Card/Grouping) / 영업 파이프라인, 부서별 인력 현황 / 뷰 전환 시 적용된 필터·정렬 상태 유지 | [패턴 PAT-05](03-screen-patterns.md) / PAT-T05 | 추적 등록·실행 미검증 |
| REF-035 | 75행 | **06** / **Object Detail Page** / 요약 헤더 + 본문(`65~70%`) + 우측 메타 패널(`30~35%`) / 고객사·계약·설비 단일 객체 상세 / 스크롤 시 식별자 헤더 고정, 우측 이력 패널 독립 | [패턴 PAT-06](03-screen-patterns.md) / PAT-T06 | 추적 등록·실행 미검증 |
| REF-036 | 76행 | **07** / **Single / Multi-Column Form** / 섹션 구분 입력 폼 + 하단 Sticky Footer / 신규 등록, 복잡 설정 편집 / 2단 폼 최대 너비 `1024px`, 이탈 시 Dirty 경고 | [패턴 PAT-07](03-screen-patterns.md) / PAT-T07 | 출처·예외 검토 후 규칙화 |
| REF-037 | 77행 | **08** / **Multi-Step Wizard** / 상단/좌측 단계 스테퍼 + 단계별 검증 폼 / 테넌트 온보딩, 대량 배포, 결재 상신 / 이전 단계 값 보존, 중복 입력 금지, 임시저장 지원 | [패턴 PAT-08](03-screen-patterns.md) / PAT-T08 | 추적 등록·실행 미검증 |
| REF-038 | 78행 | **09** / **Tabbed / Categorized Settings** / 좌측 설정 카테고리 내비 + 우측 세부 옵션 패널 / 시스템 환경설정, 보안·SSO·알림 정책 / 섹션별 독립 저장 vs 전체 저장 범위 명확화 | [패턴 PAT-09](03-screen-patterns.md) / PAT-T09 | 추적 등록·실행 미검증 |
| REF-039 | 79행 | **10** / **Fact Sheet / Print Report** / 읽기 전용 요약 시트 + 연관 링크 + 출력/PDF CTA / 감사 증빙, 발주서·세금계산서 확인 / 인쇄/PDF 레이아웃 유지, 숫자 우측 정렬 | [패턴 PAT-10](03-screen-patterns.md) / PAT-T10 | 추적 등록·실행 미검증 |
| REF-040 | 84행 | **11** / **List + Drawer** / 100% 목록 + 우측 슬라이드 패널(`480~720px`) / 목록 맥락 유지하며 빠른 단건 조회·수정 / `Esc` 닫기, 드로어 저장 시 배경 행 즉시 동기화 | [패턴 PAT-11](03-screen-patterns.md) / PAT-T11 | Lucian/프로젝트 수치 매핑 필요 |
| REF-041 | 85행 | **12** / **List + Detail (좌우 2분할)** / 좌측 요약 목록(`320~400px`) + 우측 상세(`1fr`) (1:1) / 티켓·문의 연속 검수, 결재 문서함 / 좌·우 독립 스크롤, 키보드 `↑/↓` 연속 전환 | [패턴 PAT-12](03-screen-patterns.md) / PAT-T12 | Lucian/프로젝트 수치 매핑 필요 |
| REF-042 | 86행 | **13** / **Master + Sub-Grid (상하 분할)** / 상단 마스터 그리드 + 하단 종속 그리드 (1:N) / 주문서 → 품목 목록, 청구서 → 세부 과금 / 상하 리사이즈 핸들(`4~8px`), 상단 선택 행 고정 하이라이트 | [패턴 PAT-13](03-screen-patterns.md) / PAT-T13 | Lucian/프로젝트 수치 매핑 필요 |
| REF-043 | 87행 | **14** / **Master + Sub-Grid (좌우 분할)** / 좌측 마스터 그리드 + 우측 종속 그리드 (1:N) / 코드 그룹 → 상세 코드, 카테고리 → 항목 / 양쪽 툴바의 액션 스코프 명확히 격리 | [패턴 PAT-14](03-screen-patterns.md) / PAT-T14 | 추적 등록·실행 미검증 |
| REF-044 | 88행 | **15** / **Master List + Detail + Sub-List** / 좌측 마스터 + 우측 상단 요약/폼 + 우측 하단 하위 목록 (1:N:M) / 고객사 → 계약 속성 → 청구 이력 / 우측 상단 Detail 접기/펼치기 지원으로 하단 시야 확보 | [패턴 PAT-15](03-screen-patterns.md) / PAT-T15 | 추적 등록·실행 미검증 |
| REF-045 | 89행 | **16** / **Master Grid + Tabbed Details** / 상단 마스터 그리드 + 하단 다중 탭(폼·그리드·로그) / ERP 전표 → 품목/회계분개/첨부/이력 / 탭 전환 시 Dirty 상태 감지 및 탭별 건수 배지 | [패턴 PAT-16](03-screen-patterns.md) / PAT-T16 | 추적 등록·실행 미검증 |
| REF-046 | 90행 | **17** / **Tree + Detail / Form** / 좌측 계층 트리(`240~300px`) + 우측 노드 속성 편집 / 메뉴 권한, 조직도, 분류 체계 관리 / 트리 검색·전체 펼치기/접기, DnD 이동 피드백 | [패턴 PAT-17](03-screen-patterns.md) / PAT-T17 | Lucian/프로젝트 수치 매핑 필요 |
| REF-047 | 91행 | **18** / **Tree + List + Detail (3분할)** / 좌측 트리 + 중앙 목록 + 우측 인스펙터 (Flexible Column) / 부서 → 구성원 → 프로필, 설비그룹 → 장비 → 상태 / `1440px` 이하 트리 축소, `1280px` 이하 우측 Drawer 강등 | [패턴 PAT-18](03-screen-patterns.md) / PAT-T18 | Lucian/프로젝트 수치 매핑 필요 |
| REF-048 | 96행 | **19** / **Shuttle / Dual-List Transfer** / 좌측 가용 목록 ↔ 중앙 이동 컨트롤 ↔ 우측 할당 목록 (N:M) / 역할별 사용자 배정, 컬럼 표시 설정 / 양측 개별 검색, 전체 이동/해제, 선택 건수 표시 | [패턴 PAT-19](03-screen-patterns.md) / PAT-T19 | 추적 등록·실행 미검증 |
| REF-049 | 97행 | **20** / **Matrix / Bulk Edit Grid** / 행×열 교차 매트릭스 또는 엑셀형 인라인 그리드 (N:M) / RBAC 권한 매트릭스, 단가·재고 일괄 수정 / 셀 단위 키보드 탐색, 변경 셀 Dirty 마킹, 일괄 저장 | [패턴 PAT-20](03-screen-patterns.md) / PAT-T20 | 추적 등록·실행 미검증 |
| REF-050 | 98행 | **21** / **Compare / Diff View** / 좌·우(또는 3열) 병렬 대조 뷰 / 정책 버전 비교, 감사 변경 전/후, 견적 비교 / 차이점만 보기 토글, 좌·우 동기화 스크롤(Sync Scroll) | [패턴 PAT-21](03-screen-patterns.md) / PAT-T21 | 추적 등록·실행 미검증 |
| REF-051 | 99행 | **22** / **Data Import & Mapping** / 업로드 → 헤더 자동 매핑 → 오류 행 프리뷰 → 일괄 반영 / 엑셀 대량 등록, 외부 데이터 마이그레이션 / 오류 행만 필터링해 인라인 수정 후 재검증 지원 | [패턴 PAT-22](03-screen-patterns.md) / PAT-T22 | 추적 등록·실행 미검증 |
| REF-052 | 100행 | **23** / **Split Document Review** / 좌측 원본 문서/PDF/증빙 뷰어 + 우측 입력폼·결재 의견 / 영수증 정산, 계약서 검수, OCR 검증 / 원본 확대/회전 컨트롤과 우측 검토 폼의 독립 스크롤 | [패턴 PAT-23](03-screen-patterns.md) / PAT-T23 | 추적 등록·실행 미검증 |
| REF-053 | 105행 | **24** / **Overview / KPI Dashboard** / 상단 KPI 카드 + 12컬럼 차트·위젯 그리드 / 경영·운영 현황 요약, 테넌트 헬스체크 / 기간 필터 전역 동기화, 위젯별 드릴다운 링크 제공 | [패턴 PAT-24](03-screen-patterns.md) / PAT-T24 | 추적 등록·실행 미검증 |
| REF-054 | 106행 | **25** / **Analytical List Page** / 상단 인터랙티브 차트/비주얼 필터 + 하단 연동 그리드 / 매출·장애 원인 다차원 드릴다운 분석 / 차트 세그먼트 클릭 시 하단 테이블 즉시 필터링 | [패턴 PAT-25](03-screen-patterns.md) / PAT-T25 | 추적 등록·실행 미검증 |
| REF-055 | 107행 | **26** / **Kanban / Pipeline Board** / 상태별 수평 컬럼 + 드래그 카드 / 이슈 트래킹, 채용·영업 파이프라인 / 컬럼별 WIP/건수·합계 표시, 키보드 이동 대체 수단 | [패턴 PAT-26](03-screen-patterns.md) / PAT-T26 | 추적 등록·실행 미검증 |
| REF-056 | 108행 | **27** / **Calendar / Gantt / Scheduler** / 시간축 타임라인(일/주/월) + 좌측 리소스 목록 / 공정 일정(MES), 인력·장비 배정, 예약 관리 / 줌 스케일 전환, 충돌(Overlap) 경고, 오늘(Today) 기준선 | [패턴 PAT-27](03-screen-patterns.md) / PAT-T27 | 추적 등록·실행 미검증 |
| REF-057 | 109행 | **28** / **Workbench / Spatial Canvas** / 좌측 팔레트 + 중앙 캔버스/지도 + 우측 인스펙터 / 워크플로우 빌더, 관제 지도(GIS), 설비 배치도 / 미니맵·줌/팬 컨트롤, Undo/Redo 스택, 자동 정렬 | [패턴 PAT-28](03-screen-patterns.md) / PAT-T28 | 추적 등록·실행 미검증 |
| REF-058 | 116행 | 액션 스코프 격리:** 최상위 마스터 생성(`+ 새 주문`)은 바디 헤더 우측(Primary Solid)에, 하위 항목 추가(`+ 품목 추가`)는 서브 리스트 전용 툴바(Secondary Outlined/Small)에 배치해 계층 혼동을 차단합니다. | [패턴](03-screen-patterns.md), [캔버스](06-canvas-and-evidence.md) / PAT-T13~18, CAN-T01~08 | 추적 등록·실행 미검증 |
| REF-059 | 117행 | 미저장 상태(Dirty State) 전환 방어:** Detail이나 Sub-List 편집 중 다른 마스터 행 클릭 시 즉시 전환을 막고 `[저장 후 이동] / [버리기] / [취소]` 확인 모달을 노출합니다. | [패턴](03-screen-patterns.md), [캔버스](06-canvas-and-evidence.md) / PAT-T13~18, CAN-T01~08 | 추적 등록·실행 미검증 |
| REF-060 | 118행 | 초기 선택 및 URL 깊이 동기화:** 진입 시 첫 행 자동 선택 여부 정책을 통일하고, `?masterId=102&tab=items&subId=55` 형태로 URL을 동기화해 새로고침·공유 시 동일 계층을 복원합니다. | [패턴](03-screen-patterns.md), [캔버스](06-canvas-and-evidence.md) / PAT-T13~18, CAN-T01~08 | 추적 등록·실행 미검증 |
| REF-061 | 119행 | 이중 스크롤 금지:** 페이지 전체 스크롤과 내부 패널 스크롤이 겹치지 않도록 독립 스크롤 영역을 분리하고, 분할 경계에는 `4~8px` 히트 영역의 **드래그 리사이즈 핸들**을 제공합니다. | [패턴](03-screen-patterns.md), [캔버스](06-canvas-and-evidence.md) / PAT-T13~18, CAN-T01~08 | Lucian/프로젝트 수치 매핑 필요 |
| REF-062 | 122행 | 컴포넌트 단위 반응형:** 사이드바 축소, 분할 패널 리사이즈, 우측 Drawer/AI 패널 개폐에 따라 내부 카드·폼·위젯이 깨지지 않도록 뷰포트(`@media`)가 아닌 **부모 패널 너비 기준의 CSS Container Queries(`@container`)**와 인접 카드 높이 정렬용 **CSS Subgrid**를 적용합니다. | [패턴](03-screen-patterns.md), [캔버스](06-canvas-and-evidence.md) / PAT-T13~18, CAN-T01~08 | 추적 등록·실행 미검증 |
| REF-063 | 123행 | `1920px+` (와이드):** List, Dashboard, 3분할(15, 18, 28번)은 Fluid `100%` 확장. Settings·Form·문서 Detail은 가독성을 위해 `max-width: 1040~1200px`(단일 폼 `720px`) 제한. | [패턴](03-screen-patterns.md), [캔버스](06-canvas-and-evidence.md) / PAT-T13~18, CAN-T01~08 | Lucian/프로젝트 수치 매핑 필요 |
| REF-064 | 124행 | `1440px` (표준):** LNB 펼침(`240px`) + 메인 워크스페이스(`1200px`) 최적화. 3분할 패턴의 좌측 트리는 아이콘 레일(`64px`)로 자동 축소 허용. | [패턴](03-screen-patterns.md), [캔버스](06-canvas-and-evidence.md) / PAT-T13~18, CAN-T01~08 | Lucian/프로젝트 수치 매핑 필요 |
| REF-065 | 125행 | `1280px` (최소 데스크톱):** LNB 자동 축소(`64px`). 3분할 패턴의 우측 인스펙터는 고정 패널에서 **오버레이 Drawer로 자동 강등(Graceful Degradation)**. 테이블은 좌측 식별 컬럼(`1~2개`)과 우측 액션 컬럼 고정(Pinning). | [패턴](03-screen-patterns.md), [캔버스](06-canvas-and-evidence.md) / PAT-T13~18, CAN-T01~08 | Lucian/프로젝트 수치 매핑 필요 |
| REF-066 | 132행 | 행 밀도(Row Density) 표준:** `Compact (36px)`(로그·금융·매트릭스) / `Default (44px)`(일반 관리 목록) / `Comfortable (52px+)`(2줄 텍스트·아바타 포함). | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | Lucian/프로젝트 수치 매핑 필요 |
| REF-067 | 133행 | 4대 상태 분기:** 로딩(Skeleton UI) / 초기 데이터 없음(Empty State + 생성 CTA) / 검색 결과 없음(No Results + 필터 초기화 CTA) / API 오류(Error State + 재시도 CTA). | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-068 | 134행 | 필터 & URL 동기화:** 다중 필터 조건은 상단 칩(Chip)으로 시각화하며, 필터·정렬·검색어·페이지는 URL 쿼리 파라미터와 100% 동기화합니다. | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-069 | 137행 | Optimistic UI (낙관적 업데이트):** 테이블 인라인 편집, 상태 토글, 즐겨찾기 등 빈번한 단건 액션은 스피너 대신 **UI를 즉시 선반영**하고, 서버 오류 시 자동 롤백 + 복구 안내 토스트를 제공합니다. | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-070 | 138행 | 지연 시간별 피드백 규칙:** | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-071 | 139행 | `1초 미만`: 별도 로더 없이 즉각 반영. | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-072 | 140행 | `1~3초`: 버튼 내 인라인 스피너 또는 스켈레톤 UI. | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | Lucian/프로젝트 수치 매핑 필요 |
| REF-073 | 141행 | `3~10초+`: 진행률(`%`) 표시, 취소(Cancel) 버튼 및 백그라운드 전환(Job Center 연동) 제공. | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-074 | 142행 | 피드백 컴포넌트 구분:** | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-075 | 143행 | Toast:** 일시적 결과 알림 (`3~5초` 자동 소멸, 오류 토스트는 수동 닫기, 최대 3개 스택). | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-076 | 144행 | Inline Banner:** 결제 실패·권한 만료·점검 등 지속적 주의 필요 (자동 소멸 금지, 섹션 최상단 고정). | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-077 | 145행 | AI-Native 워크플로우 검증:** AI 요약·추천·자동 분류 기능이 포함된 경우, 별도 챗봇 팝업으로 격리하기보다 기존 워크플로우에 통합하되 **근거 출처(Citation)를 결과 바로 옆에 인라인 표기**하고, 생성 결과의 수락/수정/거절(Human-in-the-loop) 컨트롤을 명확히 제공합니다. | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-078 | 148행 | `z-0`: 기본 본문 및 카드 | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-079 | 149행 | `z-10`: 테이블 고정 컬럼(Pinned Column) 및 내부 Sticky 헤더 | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-080 | 150행 | `z-20`: 페이지 바디 헤더(Sticky Header) 및 필터 툴바 | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-081 | 151행 | `z-30`: GNB / LNB 사이드바 및 하단 고정 푸터(Sticky Footer) | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-082 | 152행 | `z-40`: 드롭다운(Select/Menu), 팝오버(Popover), 날짜 선택기(Datepicker) | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-083 | 153행 | `z-50`: 드로어(Drawer), 모달(Modal), Command Palette 백드롭/컨테이너 | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-084 | 154행 | `z-60`: 토스트(Toast) 알림 및 최상위 툴팁(Tooltip) | [컴포넌트](04-lucian-components-and-redlines.md), [패턴](03-screen-patterns.md) / CMP-T04~07, PAT-T01~28 | 추적 등록·실행 미검증 |
| REF-085 | 160행 | 일관된 시각적 리듬(`4px` 미세 단위 / `8px` 기본 그리드)을 유지하기 위한 표준 간격 토큰입니다. | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-086 | 165행 | 컨테이너 외곽 패딩 (표준 / 와이드) / 좌우 `24px` / `32px`, 상 `20px`, 하 `40px` / `px-6 xl:px-8 pt-5 pb-10` / 작업 영역 확보 및 하단 스크롤 여유 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 출처·예외 검토 후 규칙화 |
| REF-087 | 166행 | 브레드크럼 ↔ 페이지 타이틀 / `4px` ~ `6px` / `gap-1` / `gap-1.5` / 단일 타이틀 블록으로 시각적 응집 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-088 | 167행 | 타이틀 ↔ 서브 설명문(Description) / `6px` ~ `8px` / `gap-1.5` / `gap-2` / 제목과 보조 설명의 즉각적 연결 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-089 | 168행 | 타이틀 영역 ↔ 페이지 탭 네비게이션 / `16px` / `gap-4` / 정체성 영역과 뷰 전환 컨트롤 분리 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-090 | 169행 | 바디 헤더(탭 포함) ↔ 메인 본문 / `20px` ~ `24px` / `gap-5` / `gap-6` / 헤더와 데이터 영역의 명확한 경계 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 출처·예외 검토 후 규칙화 |
| REF-091 | 174행 | Primary CTA ↔ Secondary CTA / `8px` / `gap-2` / 오클릭 방지 및 액션 그룹 유지 최소 거리 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-092 | 175행 | 버튼 내부 아이콘 ↔ 라벨 텍스트 / `6px` / `gap-1.5` / 아이콘과 텍스트의 시각적 일체감 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-093 | 176행 | 툴바 내 필터 칩(Filter Chips) 간격 / 가로·세로 `6px` / `gap-1.5` / 다중 줄바꿈 시에도 균일한 밀도 유지 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-094 | 177행 | 검색 인풋 ↔ 필터 드롭다운 그룹 / `8px` ~ `12px` / `gap-2` / `gap-3` / 조회 컨트롤 그룹핑 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-095 | 182행 | 다중 분할 패널 경계 (Master-Detail 등) / `0px` + `1px` Divider (`4~8px` 리사이즈 핸들) / `gap-0 border-r` / 여백 낭비 제거 및 작업 영역 극대화 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-096 | 183행 | Detail 본문 ↔ 우측 메타 사이드바 / `24px` / `gap-6` / 메인 편집 영역과 참조 정보 분리 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | 출처·예외 검토 후 규칙화 |
| REF-097 | 184행 | 대시보드 카드/위젯 그리드 간격 / `16px` ~ `20px` / `gap-4` / `gap-5` / 카드 간 명확한 독립성 확보 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-098 | 185행 | 카드 내부 패딩 (고밀도 / 일반) / `16px` / `20px` / `p-4` / `p-5` / 정보 밀도에 따른 가독성 최적화 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-099 | 186행 | 폼(Form) 필드 라벨 ↔ 인풋 박스 / `6px` / `gap-1.5` / 근접성의 원칙 준수 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-100 | 187행 | 폼 필드(Row) 간 수직 간격 / `16px` ~ `20px` / `gap-4` / `gap-5` / 인풋 간 혼동 방지 (라벨 간격의 2.5배 이상) | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-101 | 188행 | 폼 섹션(Section) 간 간격 / `32px` + Divider / `gap-8` / 논리적 입력 그룹 전환 명시 | [컴포넌트·레드라인](04-lucian-components-and-redlines.md), [규칙](07-rules-skills-and-templates.md) / CMP-T01~07, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-102 | 194행 | 디자인 리뷰, 코드 리뷰, QA 검수 및 AI 에이전트 자동 검증 시 아래 심각도 기준과 12대 체크리스트를 적용하여 판정합니다. | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-103 | 197행 | P0 (Critical / Blocker):** 데이터 손실·오작동 유발, 권한(RBAC) 노출 위반, 핵심 CTA 클릭 불가/겹침, 복합 패턴 Dirty 전환 유실, 화면 렌더링 깨짐. → **배포 불가** | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-104 | 198행 | P1 (Major):** WCAG 2.2 AA 위반(타겟 크기 `<24px`, 포커스 가림), 근접성 원칙 위반, 액션 스코프 혼선, URL 미동기화, 극단 데이터 말줄임 누락. → **릴리즈 전 수정 권고** | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | 출처·예외 검토 후 규칙화 |
| REF-105 | 199행 | P2 (Minor):** 미세한 간격(`2~4px`) 토큰 불일치, 비핵심 마이크로카피 불일치, 호버·트랜지션 미흡. → **백로그 등록** | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-106 | 202행 | 1. **[P0] 권한별 UI 상태 (RBAC):** Admin/Editor/Viewer 권한에 따라 접근 불가한 메뉴·버튼이 정책대로 숨김(Hidden) 또는 비활성화(Disabled + 사유 툴팁) 처리되었는가? | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-107 | 203행 | 2. **[P0] CTA 충돌 및 액션 스코프 격리:** 파괴적 액션(삭제/초기화)이 긍정적 액션과 분리되었으며, 복합 패턴(13~18번)에서 마스터 액션과 서브 리스트 액션의 위치·위계가 명확히 격리되었는가? | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-108 | 204행 | 3. **[P0] 오류 복구 및 Dirty State 방어:** 폼 작성 중 이탈 경고, 복합 패턴 내 다른 마스터 행 클릭 시 미저장 상태 보호, API 실패 시 입력값 보존(또는 Optimistic 롤백)이 정상 작동하는가? | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-109 | 205행 | 4. **[P1] WCAG 2.2 AA 준수:** 모든 인터랙티브 타겟이 최소 `24×24px` 이상이며, 키보드 `Tab` 이동 시 Sticky 헤더/푸터에 포커스가 가려지지 않고(`scroll-margin-top`), 다단계 폼 중복 입력이 없는가? | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | 출처·예외 검토 후 규칙화 |
| REF-110 | 206행 | 5. **[P1] 근접성의 원칙 (Law of Proximity):** 폼 라벨↔인풋 간격(`6px`)이 다음 필드와의 간격(`16~20px`)보다 최소 **2.5배 이상 좁은가?** | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-111 | 207행 | 6. **[P1] 고정 영역(Sticky) 가시성 및 이중 스크롤 금지:** `Sticky Header` + `Sticky Table Header`가 뷰포트의 **40% 이상**을 침식하지 않으며, 다중 패널에서 이중 스크롤이 발생하지 않는가? | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-112 | 208행 | 7. **[P1] Z-Index 레이어 무결성:** 테이블 고정 컬럼, Sticky 헤더, 드롭다운, 드로어, Command Palette, 토스트가 동시에 열렸을 때 레이어 역전이나 잘림(Clipping)이 없는가? | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-113 | 209행 | 8. **[P1] 컨테이너 반응형(`@container`) 및 `1280px` 강등:** 사이드바 축소·패널 리사이즈 시 내부 위젯이 깨지지 않고, `1280px` 환경에서 3분할 패턴의 Drawer 강등 및 타이틀 말줄임이 정상 작동하는가? | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | Lucian/프로젝트 수치 매핑 필요 |
| REF-114 | 210행 | 9. **[P1] 극단적 데이터 테스트 (Edge-Case):** 텍스트 `1자` / `100자+`, 데이터 `0건` / `100,000건+` 환경에서 레이아웃 붕괴, 툴팁 누락, 렌더링 지연이 없는가? | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-115 | 211행 | 10. **[P1] 수치 가독성 및 4대 상태 분기:** 모든 수치에 `tabular-nums` 우측 정렬이 적용되었고, 로딩/빈 상태/검색 결과 없음/오류 상태가 모두 분리 구현되었는가? | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-116 | 212행 | 11. **[P1] 디자인 토큰 & 멀티 모드 일관성:** W3C DTCG 3계층 토큰을 준수하며, 다크/고대비 모드 전환 시 OKLCH 명도 대비와 상태 아이콘 병기가 유지되는가? | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | 출처·예외 검토 후 규칙화 |
| REF-117 | 213행 | 12. **[P2] 키보드 퍼스트 & Command Palette:** `Cmd/Ctrl + K` 실행형 팔레트 및 마우스 없는 키보드(`Tab`, `Enter`, `Esc`, `↑/↓`)만으로 핵심 업무 완수가 가능한가? | [판정](08-results-issues-and-retest.md), [패턴](03-screen-patterns.md), [검수 규칙](07-rules-skills-and-templates.md) / RES-T01~06, RULE-T01~03 | 추적 등록·실행 미검증 |
| REF-REPORT | §6-C 코드 블록 | 검증 대상·해상도·패턴·종합 판정·심각도·위배 기준·실측·개선안 | [판정·보고서](08-results-issues-and-retest.md) / UI-T07, RES-T02 | 필터·미검증·예외 포함으로 보완 |

## 6. HTML 프로토타입의 제품 상호작용 추적

HTML은 실제 프로젝트가 아닌 예시다. 내부 Live UI 모드는 샘플 표시 전환이며 외부 프로젝트 지속 관찰의 증거가 아니다. 아래 기능의 방법론·사용 흐름을 실제 제품 명세에 연결한다.

| ID | 샘플 기능 | 상세 계약·검증 | 처리 |
| --- | --- | --- | --- |
| HTML-01 | 패턴·viewport·role·theme·data state 선택 | UI-04/05, PAT-T01~28 | 실제 사례와 상태 재현에 연결 |
| HTML-02 | 영역 오버레이·이슈 선택·주석 핀 | UI-05/06, CAN-T02/06 | 증거 revision·instanceKey 연결 |
| HTML-03 | 심각도·체크리스트·표시 필터 | UI-06/08, RES-T01/02 | 원 판정과 표시 필터 분리 |
| HTML-04 | 수정 미리보기·전체 수정 토글 | UI-06, RES-T04/05 | 원본 수정과 분리, 일괄 통과 조작 금지 |
| HTML-05 | Dirty 대화상자·단축키·명령 팔레트 | UI-공통, CMP-T06, PAT-T07/16 | 실제 저장·실패·포커스 검증 |
| HTML-06 | PNG·Markdown·JSON 출력 | UI-07, CAN-T06/08 | 실제 캡처·범위·판정 보존 |
| HTML-07 | A~J 표·hover 강조·tooltip | 컴포넌트 §4, CAN-T02/07 | 관계 문법·양끝 경계·키보드 접근 추가 |
| HTML-08 | box/live 전환 | UI-05, 컴포넌트 §4 | 구조 표시/실제 증거 표시와 관찰 세션 구분 |
| HTML-09 | pass/fail preset·수치 조절 | CMP-T01, RULE-T01 | 결함 주입 fixture로 한정 |
| HTML-10 | CSS patch·JSON 복사 | UI-06/07, RES-T05 | 실제 반영·재검증과 분리 |
| HTML-11 | resize 재측정 | LIVE-T01/06, CAN-T01/02 | 외부 수집기 이벤트·stale 처리 확장 |

## 7. 추가 기획 문서의 요구 추적

원본 [v2 초안](../reference/audit_studio.md)과 [이전 통합 검토](../reference/AUDIT_STUDIO_PURPOSE_AND_REQUIREMENTS.v3_2.md)의 §16을 출처로 삼는다. Word 원문은 문서 지도에서 접근한다. P0/P1/P2는 해당 검토 문서의 과제 우선순위이며 제품 결함 심각도가 아니다.

| 원본 과제 | 상세 문서 | 검증·결정 상태 |
| --- | --- | --- |
| P0-1 파일럿 관통 | 구현 게이트, 제품 화면 | 전체 구조·메뉴 선행, 파일럿 미선정 |
| P0-2 제품과 방법론 분리 | 제품 화면 / 도메인·패턴·규칙 | 파일별 책임 분리 |
| P0-3 기준 출처·승인 | 도메인 §4, 규칙 §2~4 | DATA-T04/06, RULE-T02 |
| P0-4 요소 재매칭 | 도메인 §3, 판정 §6 | DATA-T03, RES-T03 |
| P0-5 상태·집계 | 판정 §1~3 | RES-T01/02 |
| P1-1 패턴 정규화 | 28개 패턴 공통 계약 | PAT-T01~28 |
| P1-2 관계 문법 | Lucian 레드라인 §3~4 | CMP-T01~07 |
| P1-3 환경 지문·재현 | 도메인 §5, 연결 §3~7 | LIVE-T02/03, RES-T04 |
| P1-4 조합 축소 | 판정 §3, 검증 §3 | 전체/계획 분모 분리 |
| P1-5 스냅샷 표시 | 캔버스, 실시간 §7 | CAN-T01~08, LIVE-T07 |
| P1-6 결함 주입 | 검증 §3, 패턴·컴포넌트 tests | 실제 정답 fixture 미구현 |
| P1-7 LLM 입출력 | 규칙 §5~7 | LLM-T01~04 |
| P2-1 대규모 배포 | 백엔드 §4~6, 구현 게이트 | API-T04/05/07 |
| P2-2 데이터 보호 | 백엔드 §6, 캔버스 §5 | API-T06 |
| P2-3 접근성 매핑 | 규칙 §4, 검증 §5 | 항목별 원문·예외 매핑 필요 |
| P2-4 기존 도구 재사용 | 연결 §2, 구현 게이트 | 능력별 어댑터 계약 |
| P2-5 ID·용어·ADR | 문서 지도, 도메인, 본 추적표 | 문서 정합 검사 |
| P2-6 Studio 품질 | 제품 화면·Lucian | 후순위로 미루지 않고 UI 착수 전 검토 |
| v2 외부 티켓/CI | 백엔드·판정·구현 게이트 | 동기화·차단 상세는 확장 미결정 |
| v2 측정 계층/보안/티어 | Lucian·연결·판정 | 실제 지원 능력·샘플링 분모 검증 |

## 8. 아직 입증되지 않은 것

레퍼런스 항목의 추적 등록과 실행 가능한 규칙 완성은 다르다. 28개 화면의 실제 fixture, Lucian 128종 전부의 상세 규칙, 실제 프로젝트 선택, 전체 표준 항목 대응, 실시간 어댑터와 지연 성능, UI 시각 검토, 백엔드 복구·격리 검증은 완료되지 않았다. 이 목록은 이후 통과 근거가 생길 때 test/run ID로 갱신한다.
