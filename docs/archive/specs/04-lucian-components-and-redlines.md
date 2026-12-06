# Lucian 컴포넌트 구성과 레드라인 명세

버전: 0.1 / 작성일: 2026-12-05 / 상태: 구현·검증용 설계 초안

동작·검증 계약의 제안이며 구현 통과 기록이 아니다. 상위 기준은 [문서 지도](../AUDIT_STUDIO_PURPOSE_AND_REQUIREMENTS.md)다.

## 1. 기준 원본과 증거 수준

1차 디자인 기준은 `@lucian-seo/lucian-ui`다. 확인한 로컬 package.json 버전은 0.1.3이며 README의 0.1.1 표기는 설치 manifest와 다르다. 버전은 manifest와 패키지 digest로 고정한다. README·타입 선언·CSS의 값은 기준 후보의 근거이며 렌더링 검증을 대신하지 않는다.

[전체 128종 인벤토리](12-lucian-component-inventory.md)는 common 44·derived 16·composed 33·extended 35개의 분류와 타입 출처를 기록한다. 전체의 상세 규칙 작성 완료를 뜻하지 않는다. 아래는 첫 규칙 묶음과 Studio의 핵심 구성요소에 대한 계약이다. 나머지는 같은 문법으로 규칙·상태·fixture를 작성한 뒤 승인한다.

소스 근거는 설치본의 `dist/lib/tokens.css`, `styles.css`, `components/{layer}/{name}/{name}.d.ts`다. 원본 배포물의 source map을 활용할 수 있지만 파일이 없거나 소스 접근이 불가능하면 능력 제한을 기록한다. npm 패키지에는 데모·샘플북이 포함되지 않는다는 README 설명을 고려하여 별도 fixture를 만든다.

## 2. 토큰과 상태 해석

| 역할 | 설치본에서 확인한 후보 | 조건 |
| --- | --- | --- |
| 간격 | space-1=4, 2=8, 3=12, 4=16, 5=20, 6=24, 8=32 CSS px | 기본 토큰 값. 승인된 밀도·override가 있으면 해석 결과 사용 |
| 글자 | text-xs=.75rem, sm=.875rem, md=1rem | root font size와 모드 적용. 고정 12/14/16px로만 비교하지 않음 |
| 굵기·줄높이 | regular=400, medium=500, semibold=600; snug=1.4, normal=1.6 | 텍스트 역할별 선택 |
| 터치 조건 | control-touch-size=44px | coarse pointer용 제약. 일반 포인터와 분리 |
| 아이콘 | xs/sm/md/lg/xl → 12/16/20/24/32 기본 크기, stroke 2.25/2/1.75/1.5/1.25 | 토큰·density 해석과 SVG 실제 렌더를 구분 |

샘플의 라벨 간격 6px·본문 13px·A~J 12px 등을 Lucian 전체에 강제하지 않는다. 예를 들어 Field sm gap은 space-1, md/lg gap은 space-2다. Lucian ListRow의 텍스트 내부 gap은 space-px이며 샘플의 제목–설명 간격과 다르다.

전역 `data-density`와 행 `data-row-density`는 다르다. 한 번의 compact 설정이 두 번 축소되었다고 판단하지 않도록 적용 scope와 토큰 해석을 보존한다. 원본 computed style에서 얻은 오염된 변수값을 기대값으로 재사용하지 않고 승인 토큰 묶음에서 계산한다.

## 3. 규칙 레코드 문법

필수: id/version, definitionRef, severity, sourceRef, approval, when, subject, target?, relation, axis?, coordinateSpace, expected, tolerance, requiresCapabilities, evidencePolicy, testIds.

`relation`은 distance/size/alignment/baseline/order/cardinality/overflow/typography/icon/interaction이다. `when`은 variant/state/breakpoint/theme/density/slot 존재 조건의 선언식이다. arbitrary JavaScript를 넣지 않는다. 숫자 기대값은 fixed/range/token/허용 연산식이며 단위를 가진다. 실제값·원시 측정·반올림 표시값은 구분한다.

예: `LUC-LIST-GAP-01`, subject=media border-box inline-end, target=text border-box inline-start, relation=distance, axis=inline, when=media exists & comfortable, expected=resolved --list-row-gap, tolerance=0.5 CSS px(파일럿 후보), capability=elementGeometry, evidence=capture+slotMapping. 후보 오차값은 고정밀 fixture 검증 후 승인한다.

## 4. ListRow 구성 계약

필수 슬롯: root 1, text 1, title 1. 선택: media 0..1, description 0..1, meta 0..1, actions 0..1. 액션 슬롯 내부는 여러 컨트롤을 가질 수 있다. meta에는 시간·건수·상태를 담고 조작 컨트롤은 actions로 매핑한다.

API 근거: density=comfortable/compact, loading, selected, disabled, interactive, clamp, swipeActions. 타이틀과 설명은 ReactNode이므로 DOM tag나 줄 수를 타입만으로 확정하지 않는다. 실제 슬롯 매핑과 접근성 의미를 확인한다.

CSS 후보: comfortable padding=(space-3,space-4), gap=space-3; compact padding=(space-2,space-3), gap=space-2. title은 text-sm/weight-medium/leading-snug. description은 text-sm/leading-snug. meta는 text-xs. text grid gap은 space-px. actions 내부 gap은 space-1.

### 4.1 샘플 A~J를 Lucian에 연결하는 방법

| 관계 | 측정 경계 | Lucian 적용 조건·기준 |
| --- | --- | --- |
| A | root top/bottom ↔ media top/bottom | media 존재. 실제 정렬 여백은 행 높이·자식 높이·align으로 계산; padding과 같다고 가정하지 않음 |
| B | 인접 root 사이 + divider | 부모 목록의 gap/분리선 정책. ListRow 자체 규칙과 분리 |
| C | root top/bottom ↔ text top/bottom | 줄 수·정렬·최소 높이 고려 |
| D | 제목·설명의 line-box | fontSize×unitless leading 또는 명시 line-height. 다중 줄은 줄별 측정 능력 필요 |
| E | title 마지막 line-box ↔ description 첫 line-box | text grid gap와 실제 box/line-box를 구분. 샘플 수치 복사 금지 |
| F | root top/bottom ↔ actions top/bottom | actions 존재·컨트롤 높이 고려 |
| G | root inline-start ↔ media inline-start | media가 첫 슬롯일 때 root border/padding+슬롯 위치로 계산 |
| H | media inline-end ↔ text inline-start | media/text 인접일 때 --list-row-gap. 다른 슬롯이면 새 관계 정의 |
| I | text inline-end ↔ actions inline-start | meta가 사이에 있으면 직접 gap 규칙 금지; text→meta, meta→actions로 분해 |
| J | actions inline-end ↔ root inline-end | actions가 마지막일 때 border/padding 고려 |

media가 없으면 A/G/H는 적용 불가가 될 수 있으나 root→text 시작 여백 규칙을 별도로 실행한다. description이 없으면 E는 해당 없음이다. 이 조건은 캡처가 해당 슬롯을 완전히 관찰했을 때만 확정한다.

### 4.2 상태·행동 검사

loading의 placeholder가 실제 구조를 반영하는지, 선택 행 표시와 포커스가 다른지, disabled 정책과 조작이 일치하는지 확인한다. interactive row의 주 링크와 보조 actions가 중복 실행되지 않아야 한다. swipe는 대체 메뉴/키보드 경로를 정의하고 3개 초과 액션은 API 문서의 제한에 대한 후보 검사로 둔다.

CMP-T01: comfortable/compact × 설명 있음/없음 × media/meta/actions 조합; 긴 제목·두 줄 설명·비활성·loading·선택; 반복 40행 중 3행만 gap 이탈을 찾아 해당 instanceKey에 기록. 정상 샘플의 다른 상태를 오류로 오인하지 않는다.

## 5. Field·Input·FormSection

Field는 label·control 필수, hint·error·required/optional 표시 선택이다. required와 optional을 동시에 허용하지 않는 타입 계약을 기준 후보로 기록한다. children(field)에서 받은 id/aria-labelledby/aria-describedby/aria-invalid/required가 실제 입력에 연결되었는지 검사한다.

Field sm의 label=text-sm, helper=text-xs, gap=space-1; md는 text-sm/text-sm/gap space-2; lg는 text-md/text-sm/gap space-2. inline/stacked 및 labelHidden을 분리한다. 숨은 label은 접근성 이름까지 사라진 것과 구분한다.

Input의 display box·hit area·border·padding·아이콘 슬롯을 구분하고 Field의 여백과 혼동하지 않는다. FormSection은 제목·설명·필드 그룹·오류 요약·액션 범위를 정의하며 자동으로 모든 폼을 2열로 만들지 않는다.

CMP-T02: label 클릭→control 포커스, hint/error 순서, invalid 연결, 필수/선택 충돌, 저장 오류 후 값 보존, 키보드 첫 오류 접근, 긴 한국어 label, inline→stacked 전환.

## 6. Button·IconButton·Icon

Button variants=solid/soft/outline/ghost/plain; tones=accent/neutral/success/warning/danger; sizes=sm/md/lg; shape=rounded/pill. 내용·선행/후행 아이콘·busy 표시·실제 hit area를 슬롯으로 기록한다.

기본 size 후보: sm height=space-8/pad=space-3/text-sm, md=space-10/space-4/text-sm, lg=space-12/space-6/text-md. coarse pointer에서는 min-height가 control-touch-size와의 최대값으로 바뀐다. density·root font·프로젝트 override를 해석한 뒤 비교한다.

loading은 API 문서상 aria-disabled/aria-busy와 핸들러 차단을 사용하며 disabled 속성과 동일 취급하지 않는다. href는 링크 의미다. 아이콘-only 버튼에는 접근 가능한 이름이 필요하다. Icon label 없음은 장식용 aria-hidden 계약이며 모든 아이콘에 중복 label을 강제하지 않는다.

CMP-T03: size×loading/disabled×pointer 조건; loading 중 중복 실행 방지와 포커스 유지; link 의미; icon-only 이름; 실제 SVG box·stroke·토큰 일치. 버튼 외곽 rect만으로 전체 클릭 가능 면적을 단정하지 않는다.

## 7. Table·DataGrid·FilterBar·BulkActionBar

Table은 실제 table/caption/head/body/row/cell을 매핑한다. rowKey는 인스턴스 키, numeric column은 정렬·tabular numbers를 검토한다. Table과 편집형 DataGrid는 역할·키보드 계약이 달라 같은 규칙으로 묶지 않는다.

Table API에는 loading/empty/error, 정렬·선택·density·stickyHeader가 있다. 오류와 잔존 rows가 함께 있으면 오류 표시와 기존 데이터 유지 상태로 검사한다. 빈 데이터·검색 결과 없음·API 오류·loading을 각각의 사례로 정의한다.

FilterBar와 URL의 필터/정렬/페이지 연계는 앱 정책이다. BulkActionBar는 선택된 키 집합과 동작 범위를 표시하며 페이지 전체 액션과 분리한다. row/column pinning, virtualization, cell editing은 선택한 실제 컴포넌트 지원 능력을 확인한 후 적용한다.

CMP-T04: 선택→정렬→페이지 전환의 키 일관성, 부분 API 실패, loading 우선순위, 숫자·결측 표시, 가로 스크롤 키보드 접근, 첫 행만이 아닌 전체 선언 범위 검사.

## 8. AppShell·PageHeader·SidebarNav·Toolbar

AppShell은 rail/header/work/dock 논리 구역을 정의한다. 설치 타입 설명상 viewport breakpoint를 사용하는 셸이므로 좁은 embedded container에 넣었다고 컨테이너 반응형이 보장되지 않는다. Studio canvas의 target viewport는 work 영역과 별도다.

PageHeader는 위치·제목·설명·상태·actions·tabs를 정의하고 primary/bulk/secondary 범위를 구분한다. SidebarNav는 현재 경로·확장 상태·권한 접근을, Toolbar는 그룹·overflow·키보드 순서를 정의한다. 숫자 폭·header 높이 한계는 승인된 프로젝트 레드라인으로 정한다.

CMP-T05: 긴 제목·보조 액션 overflow·깊은 메뉴·역할 전환·좁은 Studio 창·dock 변경 후 대상 좌표 불변.

## 9. Drawer·Modal·Popover·Menu·Tabs·CommandPalette

공통 슬롯은 trigger, surface, title, body, actions, backdrop(해당 시), portalOwner다. open/closed/loading/dirty/error를 구분하고 열기·닫기·포커스 진입·복귀·Esc·중첩 레이어를 검증한다. 모든 팝오버에 modal focus trap을 강제하지 않는다.

Tabs는 tablist/tab/tabpanel 연결, 선택과 포커스 이동 방식, 숨은 패널 검사 범위를 정의한다. Drawer/Modal 저장 후 원본 행 동기화는 업무 시나리오로 검증한다. CommandPalette는 검색 결과 없음·키보드 이동·권한에 따른 실행 가능 여부를 갖는다.

CMP-T06: 중첩 메뉴+드로어+토스트에서 가림·clipping·포커스 유실, dirty 상태의 저장/버리기/취소, trigger 제거 후 안전한 복귀, stale 탭 결과 미표시.

## 10. Card·EmptyState·Callout·Toast·Progress

Card는 title/content/media/actions 구성과 heading 위계, EmptyState는 initial-empty/no-results/error를 구분할 액션, Callout은 지속되는 경고, Toast는 일시적 결과와 dismiss 정책을 가진다. Progress·BackgroundProgress는 실제 진행 가능 정보와 불확정 진행을 구분한다.

지속 오류를 짧은 토스트 하나로만 숨기지 않는다. 대상 업무의 지연/취소 정책을 승인하고, 진행률을 모르면 임의 백분율을 만들지 않는다. 모션·알림 갱신은 접근성·reduced-motion 조건을 포함한다.

CMP-T07: 서버 오류·느린 응답·취소·중복 알림, 빈 상태 CTA, 작은 화면 카드 overflow, 숫자·텍스트 갱신 후 정보 위계 유지.

## 11. 규칙 승격 조건과 남은 작업

각 규칙은 source-linked draft → 정상/결함 fixture → 수치·상태 검증 → 사람의 기준 검토 → 승인 baseline 순서로 승격한다. 라이브러리 내부 구현의 오류를 통과 기준으로 고정하지 않는다.

전체 128종의 개별 슬롯·상태·레드라인·상호작용 명세는 인벤토리에서 완료 상태를 추적한다. 위 묶음 밖의 구성요소와 모든 변형의 상세 규칙은 아직 작성·검증되지 않았다. 따라서 현재 문서 묶음은 Lucian 전체 검사 완료를 주장하지 않는다.
