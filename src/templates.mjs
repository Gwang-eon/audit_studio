export const SCREEN_PATTERN_GROUPS = [
  {
    group: 'A. 조회 및 목록형 (List & Collection)',
    items: [
      { id: 'PAT-01', code: '01', name: 'Basic List' },
      { id: 'PAT-02', code: '02', name: 'Card / Gallery List' },
      { id: 'PAT-03', code: '03', name: 'Inline Expandable List' },
      { id: 'PAT-04', code: '04', name: 'Worklist / Inbox' },
      { id: 'PAT-05', code: '05', name: 'Multi-View / Grouped List' },
    ],
  },
  {
    group: 'B. 단독 상세 및 입력형 (Detail & Form)',
    items: [
      { id: 'PAT-06', code: '06', name: 'Object Detail Page' },
      { id: 'PAT-07', code: '07', name: 'Single / Multi-Column Form' },
      { id: 'PAT-08', code: '08', name: 'Multi-Step Wizard' },
      { id: 'PAT-09', code: '09', name: 'Tabbed / Categorized Settings' },
      { id: 'PAT-10', code: '10', name: 'Fact Sheet / Print Report' },
    ],
  },
  {
    group: 'C. 마스터-디테일 및 복합 분할형 (Master-Detail)',
    items: [
      { id: 'PAT-11', code: '11', name: 'List + Drawer' },
      { id: 'PAT-12', code: '12', name: 'List + Detail (좌우 2분할)' },
      { id: 'PAT-13', code: '13', name: 'Master + Sub-Grid (상하 분할)' },
      { id: 'PAT-14', code: '14', name: 'Master + Sub-Grid (좌우 분할)' },
      { id: 'PAT-15', code: '15', name: 'Master List + Detail + Sub-List (1:N:M)' },
      { id: 'PAT-16', code: '16', name: 'Master Grid + Tabbed Details' },
      { id: 'PAT-17', code: '17', name: 'Tree + Detail / Form' },
      { id: 'PAT-18', code: '18', name: 'Tree + List + Detail (3분할)' },
    ],
  },
  {
    group: 'D. 편집·매핑·검토 특화형 (Manipulation)',
    items: [
      { id: 'PAT-19', code: '19', name: 'Shuttle / Dual-List Transfer' },
      { id: 'PAT-20', code: '20', name: 'Matrix / Bulk Edit Grid' },
      { id: 'PAT-21', code: '21', name: 'Compare / Diff View' },
      { id: 'PAT-22', code: '22', name: 'Data Import & Mapping' },
      { id: 'PAT-23', code: '23', name: 'Split Document Review' },
    ],
  },
  {
    group: 'E. 분석·일정·운영 특화형 (Analytics & Ops)',
    items: [
      { id: 'PAT-24', code: '24', name: 'Overview / KPI Dashboard' },
      { id: 'PAT-25', code: '25', name: 'Analytical List Page' },
      { id: 'PAT-26', code: '26', name: 'Kanban / Pipeline Board' },
      { id: 'PAT-27', code: '27', name: 'Calendar / Gantt / Scheduler' },
      { id: 'PAT-28', code: '28', name: 'Workbench / Spatial Canvas' },
    ],
  },
];

export const SCREEN_PATTERNS = SCREEN_PATTERN_GROUPS.flatMap(group =>
  group.items.map(item => ({
    ...item,
    group: group.group,
    label: `${item.code}. ${item.name}`,
  }))
);

export const VERIFICATION_TEMPLATES = [
  {
    id: 'lucian-ui-standard',
    name: 'Lucian UI 디자인 시스템 표준',
    category: 'Design System',
    description:
      'Lucian UI 0.1.3 표준 타이포그래피 하한(12px+), 컨트롤 높이·모서리 반경(4px), 카드 표면(8px)을 검증합니다.',
    rules: [
      {
        id: 'lucian-body-font',
        name: '본문 기본 글자 크기 (--text-sm)',
        selector: 'body',
        property: 'font-size',
        expected: '14px',
        tolerance: 0.5,
      },
      {
        id: 'lucian-btn-height',
        name: 'Button 컨트롤 최소 높이',
        selector: '[data-ds-component*="Button"]',
        property: 'min-height',
        expected: '32px',
        tolerance: 2,
      },
      {
        id: 'lucian-btn-radius',
        name: 'Button 컨트롤 모서리 (--radius-control)',
        selector: '[data-ds-component*="Button"]',
        property: 'border-radius',
        expected: '4px',
        tolerance: 0.5,
      },
      {
        id: 'lucian-input-height',
        name: 'Input 입력창 최소 높이',
        selector: 'input:not([type="checkbox"]):not([type="radio"]):not([type="file"])',
        property: 'min-height',
        expected: '32px',
        tolerance: 2,
      },
      {
        id: 'lucian-badge-font',
        name: 'Badge 최소 글자 크기 (--text-xs 하한)',
        selector: '[data-ds-component*="Badge"]',
        property: 'font-size',
        expected: '12px',
        tolerance: 0.5,
      },
    ],
  },
  {
    id: 'redline-list-row-aj',
    name: '리스트 행 레드라인 스펙 (A~J)',
    category: 'Component Redline',
    description:
      '리스트 행의 좌우 여백(G/J), 아이콘·텍스트·액션 간격(H/I), 행 내부 상하 여백(A/C/F) 및 줄 높이(D/E)를 검증합니다.',
    rules: [
      {
        id: 'token-g-pad-left',
        name: '[G] 리스트 좌측 여백',
        selector: '.spec-row, [role="listitem"], .list-row',
        property: 'padding-left',
        expected: '16px',
        tolerance: 1,
      },
      {
        id: 'token-j-pad-right',
        name: '[J] 리스트 우측 여백',
        selector: '.spec-row, [role="listitem"], .list-row',
        property: 'padding-right',
        expected: '16px',
        tolerance: 1,
      },
      {
        id: 'token-h-icon-gap',
        name: '[H] 아이콘-텍스트 간격',
        selector: '.spec-row, [role="listitem"], .list-row',
        property: 'gap',
        expected: '12px',
        tolerance: 1,
      },
      {
        id: 'token-c-pad-top',
        name: '[C] 행 상단 여백',
        selector: '.spec-row, [role="listitem"], .list-row',
        property: 'padding-top',
        expected: '12px',
        tolerance: 2,
      },
      {
        id: 'token-d-line-height',
        name: '[D] 텍스트 라인 높이',
        selector: '.spec-title, .list-row-title',
        property: 'line-height',
        expected: '24px',
        tolerance: 2,
      },
      {
        id: 'token-e-title-desc-gap',
        name: '[E] 타이틀-서브텍스트 간격',
        selector: '.spec-text-group, .list-row-content',
        property: 'row-gap',
        expected: '4px',
        tolerance: 1,
      },
    ],
  },
  {
    id: 'form-proximity-toolbar',
    name: '폼 근접성 & 툴바 간격 (PAT-07 / PAT-15)',
    category: 'Screen Pattern',
    description:
      '근접성의 원칙(라벨↔인풋 대비 필드 간격 확보), 툴바 버튼 간격, 입력 폼 행 간격을 검증합니다.',
    rules: [
      {
        id: 'toolbar-gap',
        name: '툴바 컨트롤 간격',
        selector: '.toolbar, [role="toolbar"]',
        property: 'gap',
        expected: '12px',
        tolerance: 4,
      },
      {
        id: 'form-field-gap',
        name: '폼 필드 세로 간격',
        selector: 'form',
        property: 'row-gap',
        expected: '16px',
        tolerance: 2,
      },
      {
        id: 'label-font-size',
        name: '필드 라벨 글자 크기',
        selector: 'label',
        property: 'font-size',
        expected: '12px',
        tolerance: 2,
      },
      {
        id: 'button-min-height',
        name: '인터랙션 버튼 최소 높이',
        selector: 'button',
        property: 'min-height',
        expected: '30px',
        tolerance: 4,
      },
    ],
  },
  {
    id: 'dashboard-card-layout',
    name: '대시보드·카드 그리드 (PAT-02 / PAT-24)',
    category: 'Screen Pattern',
    description:
      'KPI 카드 패딩, 모서리 반경, 그리드 간격 및 섹션 제목 크기를 검증합니다.',
    rules: [
      {
        id: 'card-padding-top',
        name: '카드 내부 상단 패딩',
        selector: '.card, [data-ds-component*="Card"], article',
        property: 'padding-top',
        expected: '16px',
        tolerance: 4,
      },
      {
        id: 'card-radius',
        name: '카드 표면 모서리 (--radius-surface)',
        selector: '.card, [data-ds-component*="Card"]',
        property: 'border-radius',
        expected: '8px',
        tolerance: 2,
      },
      {
        id: 'grid-gap',
        name: '카드 그리드 간격',
        selector: '.grid, .stat-grid, .cards',
        property: 'gap',
        expected: '16px',
        tolerance: 4,
      },
    ],
  },
];
