// Actionable UX heuristic analysis, visual zone decomposition, root-cause grouping,
// cross-screen consistency matrix, and dual-audience Action Brief generators.

function parsePx(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const match = String(value || '').trim().match(/^(-?\d*\.?\d+)px$/);
  return match ? parseFloat(match[1]) : null;
}

function parseRgb(str) {
  if (!str) return null;
  const s = String(str).trim().toLowerCase();
  if (s === 'transparent' || s === 'none') return null;
  const srgb = s.match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/);
  if (srgb) {
    const a = srgb[4] !== undefined ? parseFloat(srgb[4]) : 1;
    if (a <= 0.05) return null;
    return {
      r: Math.round(Number(srgb[1]) * 255),
      g: Math.round(Number(srgb[2]) * 255),
      b: Math.round(Number(srgb[3]) * 255),
      a,
    };
  }
  const rgba = s.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)/);
  if (rgba) {
    const a = rgba[4] !== undefined ? parseFloat(rgba[4]) : 1;
    if (a <= 0.05) return null;
    return { r: Number(rgba[1]), g: Number(rgba[2]), b: Number(rgba[3]), a };
  }
  const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split('').map(c => c + c).join('') : hex[1];
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: 1,
    };
  }
  return null;
}

function rgbToHsl(rgb) {
  if (!rgb) return null;
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s, l };
}

function isVividAccentColor(bgStr) {
  const s = String(bgStr || '').trim().toLowerCase();
  const oklch = s.match(/^oklch\(\s*([\d.]+)%?\s+([\d.]+)/);
  if (oklch) {
    const l = oklch[1].includes('.') && Number(oklch[1]) <= 1 ? Number(oklch[1]) : Number(oklch[1]) / 100;
    const c = Number(oklch[2]);
    return c >= 0.08 && l >= 0.2 && l <= 0.8;
  }
  const hsl = rgbToHsl(parseRgb(bgStr));
  if (!hsl) return false;
  return hsl.s >= 0.35 && hsl.l >= 0.18 && hsl.l <= 0.72;
}

function unionRect(rects) {
  const valid = rects.filter(r => r && r.width > 0 && r.height > 0);
  if (!valid.length) return null;
  const x1 = Math.min(...valid.map(r => r.x));
  const y1 = Math.min(...valid.map(r => r.y));
  const x2 = Math.max(...valid.map(r => r.x + r.width));
  const y2 = Math.max(...valid.map(r => r.y + r.height));
  return {
    x: Math.round(x1),
    y: Math.round(y1),
    width: Math.round(x2 - x1),
    height: Math.round(y2 - y1),
  };
}

function rectArea(r) {
  return r && r.width > 0 && r.height > 0 ? r.width * r.height : 0;
}

function isResizeHandle(el) {
  if (!el?.rect) return false;
  if (el.role === 'separator') return true;
  if ((el.rect.width <= 12 || el.rect.height <= 12) && /열\s*너비|resize|크기\s*조절|분할/i.test(el.name || '')) {
    return true;
  }
  return false;
}

function isSkipOrHidden(el) {
  if (!el?.rect) return true;
  if (el.rect.width <= 2 || el.rect.height <= 2) return true;
  if (el.rect.y + el.rect.height <= 0 || el.rect.x + el.rect.width <= 0) return true;
  return false;
}

/**
 * Decomposes a captured screen into semantic business UI zones (GNB, Header/CTA, Tabs, Toolbar, Table/Main, Pagination).
 */
export function detectScreenZones(run) {
  const elements = (run?.elements || []).filter(el => el?.rect && !isSkipOrHidden(el));
  const vpW = run?.viewport?.width || run?.document?.viewportWidth || 1440;
  const vpH = run?.viewport?.height || run?.document?.viewportHeight || 1000;
  const vpArea = Math.max(1, vpW * vpH);
  const zones = [];

  const pushZone = (id, label, role, rect, elementCount = 1) => {
    if (!rect || rect.width < 24 || rect.height < 16) return;
    const clippedW = Math.max(0, Math.min(rect.x + rect.width, vpW) - Math.max(rect.x, 0));
    const clippedH = Math.max(0, Math.min(rect.y + rect.height, vpH) - Math.max(rect.y, 0));
    const ratio = Math.min(100, Math.round(((clippedW * clippedH) / vpArea) * 1000) / 10);
    zones.push({ id, label, role, rect, areaRatio: ratio, elementCount });
  };

  // 1. Left GNB / Sidebar
  const sidebarCandidates = elements
    .filter(
      el =>
        ['aside', 'nav'].includes(el.tag) &&
        el.rect.x < 80 &&
        el.rect.width >= 140 &&
        el.rect.width <= vpW * 0.35 &&
        el.rect.height >= vpH * 0.4
    )
    .sort((a, b) => rectArea(b.rect) - rectArea(a.rect));
  const sidebar = sidebarCandidates[0] || null;
  if (sidebar) {
    const insideSidebar = elements.filter(
      el => el.rect.x >= sidebar.rect.x - 4 && el.rect.x + el.rect.width <= sidebar.rect.x + sidebar.rect.width + 8
    );
    pushZone('sidebar', '좌측 네비게이션 (GNB)', 'navigation', sidebar.rect, insideSidebar.length);
  }
  const mainLeft = sidebar ? sidebar.rect.x + sidebar.rect.width : 0;

  // 2. Global Topbar
  const topbar = elements
    .filter(
      el =>
        (el.tag === 'header' || el.role === 'banner') &&
        el.rect.y <= 16 &&
        el.rect.height >= 36 &&
        el.rect.height <= 96 &&
        el.rect.width >= vpW * 0.5
    )
    .sort((a, b) => rectArea(b.rect) - rectArea(a.rect))[0];
  if (topbar) {
    pushZone('topbar', '상단 글로벌 바', 'chrome', topbar.rect, 1);
  }

  // 3. Page Header & Primary CTA band
  const h1 = elements.find(el => el.tag === 'h1' && el.rect.x >= mainLeft - 10) || elements.find(el => el.tag === 'h2' && el.rect.x >= mainLeft - 10);
  if (h1) {
    const headerBandEls = elements.filter(
      el =>
        el.rect.x >= mainLeft - 10 &&
        Math.abs(el.rect.y - h1.rect.y) <= 44 &&
        el.rect.height <= 90 &&
        ['h1', 'h2', 'button', 'a', 'header'].includes(el.tag)
    );
    pushZone('page-header', '페이지 헤더 · 핵심 액션', 'header', unionRect([h1.rect, ...headerBandEls.map(e => e.rect)]), headerBandEls.length);
  }

  // 4. Tabs bar
  const tabEls = elements.filter(el => el.role === 'tab' || el.role === 'tablist');
  if (tabEls.length) {
    pushZone('tabs', '뷰 전환 탭', 'navigation', unionRect(tabEls.map(e => e.rect)), tabEls.length);
  }

  // 5. Search / Filter Toolbar
  const searchInput = elements.find(
    el => el.tag === 'input' && el.rect.x >= mainLeft - 10 && el.rect.y < vpH * 0.6
  );
  if (searchInput) {
    const toolbarEls = elements.filter(
      el =>
        el.rect.x >= mainLeft - 10 &&
        Math.abs(el.rect.y - searchInput.rect.y) <= 28 &&
        el.rect.height <= 56 &&
        ['input', 'button', 'select'].includes(el.tag)
    );
    pushZone('toolbar', '검색 · 필터 툴바', 'toolbar', unionRect([searchInput.rect, ...toolbarEls.map(e => e.rect)]), toolbarEls.length);
  }

  // 6. Main Collection / Table / Content
  const collections = elements
    .filter(
      el =>
        (['table', 'main'].includes(el.tag) || ['grid', 'table', 'list'].includes(el.role)) &&
        el.rect.x >= mainLeft - 12 &&
        el.rect.width >= (vpW - mainLeft) * 0.45 &&
        el.rect.height >= 120
    )
    .sort((a, b) => {
      const aTable = ['table'].includes(a.tag) || ['grid', 'table'].includes(a.role) ? 1 : 0;
      const bTable = ['table'].includes(b.tag) || ['grid', 'table'].includes(b.role) ? 1 : 0;
      if (aTable !== bTable) return bTable - aTable;
      return rectArea(b.rect) - rectArea(a.rect);
    });
  const primaryContent = collections[0] || null;
  if (primaryContent) {
    const isTable = primaryContent.tag === 'table' || ['grid', 'table'].includes(primaryContent.role);
    pushZone(
      'content',
      isTable ? '메인 데이터 테이블' : '메인 콘텐츠 영역',
      'content',
      primaryContent.rect,
      elements.filter(el => el.parentId === primaryContent.id).length || 1
    );
  }

  // 7. Pagination bar (heuristic: page number buttons 1, 2, 3... or nav near bottom of table)
  const pageButtons = elements.filter(
    el =>
      ['button', 'a'].includes(el.tag) &&
      el.rect.x >= mainLeft &&
      /^\d{1,3}$/.test((el.name || '').trim()) &&
      el.rect.height >= 24 &&
      el.rect.height <= 44 &&
      el.rect.width <= 48
  );
  if (pageButtons.length >= 2) {
    const pageY = pageButtons[0].rect.y;
    const sameRow = pageButtons.filter(b => Math.abs(b.rect.y - pageY) <= 16);
    if (sameRow.length >= 2) {
      pushZone('pagination', '페이지네이션 제어', 'pagination', unionRect(sameRow.map(e => e.rect)), sameRow.length);
    }
  }

  return zones;
}

function enrichFindingGuidance(finding) {
  const rule = String(finding.ruleId || '');
  if (finding.impact && finding.action) return finding;

  if (rule.startsWith('axe:')) {
    return {
      ...finding,
      category: 'accessibility',
      audience: ['dev'],
      impact: '보조기술(스크린리더)·키보드 사용자 또는 저시력 사용자가 이 요소를 정상적으로 인지·조작하지 못할 수 있습니다.',
      action: finding.remediationNote || finding.suggestion || 'WCAG 접근성 기준에 맞게 시맨틱 속성·명도 대비·ARIA 라벨을 보완하세요.',
    };
  }
  if (rule === 'target-size-review') {
    return {
      ...finding,
      category: 'accessibility',
      audience: ['design', 'dev'],
      impact: '클릭·터치 영역이 24px 미만이면 마우스 정밀 조작 피로도가 높아지고 태블릿/터치 환경에서 오탭이 발생합니다.',
      action: '버튼·링크의 시각 높이 또는 투명 padding 히트 영역을 최소 24×24px(권장 32px) 이상으로 확보하세요.',
    };
  }
  if (rule === 'document-overflow') {
    return {
      ...finding,
      category: 'viewport',
      audience: ['dev'],
      impact: '문서 가로 폭이 뷰포트를 넘어 불필요한 가로 스크롤이 생기고 우측 액션 버튼이 화면 밖으로 밀립니다.',
      action: '고정 width 요소를 확인하고 flex/grid 컨테이너에 min-width: 0 및 overflow-x 처리를 적용하세요.',
    };
  }
  if (rule === 'layout-overlap') {
    return {
      ...finding,
      category: 'layout',
      audience: ['design', 'dev'],
      impact: '클릭 가능한 요소끼리 겹쳐 사용자가 의도한 버튼을 누르기 어렵고 UI가 깨져 보입니다.',
      action: '상위 컨테이너의 gap, flex-wrap 또는 반응형 브레이크포인트를 조정해 요소 충돌을 해소하세요.',
    };
  }
  if (rule === 'layout-row-align') {
    return {
      ...finding,
      category: 'layout',
      audience: ['design', 'dev'],
      impact: '같은 줄에 놓인 컨트롤의 세로 중심선이 어긋나 화면의 시각적 정돈감과 완성도가 떨어집니다.',
      action: '부모 컨테이너에 align-items: center를 적용하거나 동일 행 컨트롤 높이를 통일하세요.',
    };
  }
  if (rule.startsWith('layout:')) {
    return {
      ...finding,
      category: 'pattern',
      audience: ['pm', 'design', 'dev'],
      impact: '업무 화면 표준 배치 순서와 어긋나 사용자가 화면 진입 시 탐색 흐름을 직관적으로 파악하기 어렵습니다.',
      action: finding.remediationNote || finding.suggestion || '지정된 업무 패턴의 권장 배치 순서에 맞게 영역 위치를 조정하세요.',
    };
  }
  return {
    ...finding,
    category: 'consistency',
    audience: ['design', 'dev'],
    impact: '등록된 디자인 토큰 기준과 실제 렌더링 값이 달라 화면 간 시각 일관성이 깨집니다.',
    action: finding.remediationNote || finding.suggestion || '하드코딩된 스타일을 디자인 시스템 토큰 또는 공통 컴포넌트로 통일하세요.',
  };
}

/**
 * Generates real UX heuristic insights and structured 6-dimension diagnosis for a single captured run.
 */
export function analyzeScreenUx(run, project = null) {
  if (!run) return null;
  const elements = (run.elements || []).filter(el => el?.rect && !isSkipOrHidden(el));
  const vpW = run.viewport?.width || run.document?.viewportWidth || 1440;
  const vpH = run.viewport?.height || run.document?.viewportHeight || 1000;
  const allowlist = Array.isArray(project?.allowlist) ? project.allowlist : [];
  const isAllowlisted = (ruleId, selector = '*') =>
    allowlist.some(
      entry =>
        entry?.ruleId === ruleId &&
        (!entry.selector || entry.selector === '*' || entry.selector === selector)
    );

  const zones = detectScreenZones(run);
  const sidebarZone = zones.find(z => z.id === 'sidebar');
  const contentZone = zones.find(z => z.id === 'content');
  const paginationZone = zones.find(z => z.id === 'pagination');
  const mainLeft = sidebarZone ? sidebarZone.rect.x + sidebarZone.rect.width : 0;

  // Component inventory (ground truth statistics from real DOM)
  const headings = elements.filter(el => /^h[1-3]$/.test(el.tag));
  const h1 = headings.find(el => el.tag === 'h1') || headings[0] || null;
  const h1Size = parsePx(h1?.styles?.['font-size']) || (h1?.rect?.height ? Math.round(h1.rect.height * 0.65) : null);

  const textSamples = elements
    .filter(el => ['p', 'td', 'span', 'li', 'a', 'div'].includes(el.tag) && el.name && el.name.length >= 6)
    .map(el => parsePx(el.styles?.['font-size']))
    .filter(v => v && v >= 10 && v <= 20)
    .sort((a, b) => a - b);
  const bodyFontSize = textSamples.length ? textSamples[Math.floor(textSamples.length / 2)] : null;

  const realButtons = elements.filter(
    el => (el.tag === 'button' || el.role === 'button') && !isResizeHandle(el) && el.rect.height >= 20 && el.rect.width >= 20
  );
  const btnHeightMap = new Map();
  for (const btn of realButtons) {
    const h = Math.round(btn.rect.height / 2) * 2; // bucket to nearest 2px
    btnHeightMap.set(h, (btnHeightMap.get(h) || 0) + 1);
  }
  const buttonHeights = [...btnHeightMap.entries()]
    .map(([height, count]) => ({ height, count }))
    .sort((a, b) => b.count - a.count);

  const primaryCtas = realButtons.filter(
    btn => btn.rect.y < vpH && isVividAccentColor(btn.styles?.['background-color'])
  );

  // Heuristic UX Insights
  const uxInsights = [];
  const pushInsight = item => {
    const waived = isAllowlisted(item.ruleId, item.selector || '*');
    uxInsights.push({
      id: `insight:${item.ruleId}`,
      source: 'ux-heuristic',
      status: waived ? 'waived' : item.severity === 'P1' ? 'open' : 'review',
      triage: waived ? 'false-positive' : 'unreviewed',
      ...item,
    });
  };

  // 1. Viewport Bottom/Right Clipping of Interactive Navigation / Controls
  const clippedNavControls = elements.filter(el => {
    if (!['button', 'a', 'input', 'select'].includes(el.tag) && el.role !== 'tab') return false;
    if (isResizeHandle(el)) return false;
    const { x, y, width, height } = el.rect;
    // Starts visibly inside the fold, but cut off by viewport bottom or right edge by >= 8px
    const bottomCut = y >= 0 && y < vpH - 4 && y + height > vpH + 8;
    const rightCut = x >= 0 && x < vpW - 4 && x + width > vpW + 8;
    // Focus on persistent sidebar/header/above-fold controls rather than long scrolling body lists
    const isSidebarOrHeader = sidebarZone ? x < sidebarZone.rect.x + sidebarZone.rect.width + 8 : y < 120;
    return (bottomCut && isSidebarOrHeader) || rightCut;
  });

  if (clippedNavControls.length > 0) {
    const sample = clippedNavControls[0];
    const names = clippedNavControls
      .map(el => el.name)
      .filter(Boolean)
      .slice(0, 3)
      .join(', ');
    pushInsight({
      ruleId: 'ux-viewport-clipping',
      category: 'viewport',
      severity: 'P1',
      confidence: 'high',
      title: `기본 뷰포트 경계에서 핵심 메뉴·컨트롤 잘림 (${clippedNavControls.length}건)`,
      selector: sample.selector,
      rect: sample.rect,
      elementIds: clippedNavControls.map(el => el.id),
      actual: `${names || sample.selector} (y=${Math.round(sample.rect.y)}px, 하단 ${Math.round(sample.rect.y + sample.rect.height)}px / 뷰포트 ${vpH}px)`,
      expected: `기본 뷰포트(${vpW}×${vpH}) 내 핵심 네비게이션 완전 노출 또는 스크롤 힌트 제공`,
      impact: `기본 해상도에서 좌측 하단 '${sample.name || '메뉴'}' 항목이 잘려 사용자가 스크롤 가능 여부나 설정 메뉴 존재를 놓칠 수 있습니다.`,
      action: '사이드바 섹션 상하 간격을 2~4px 압축하거나 하단 설정 영역을 sticky footer로 분리해 잘림 없이 노출하세요.',
      audience: ['design', 'dev'],
    });
  }

  // 2. Text truncation without ellipsis
  const truncatedEls = elements.filter(el => el.textTruncated);
  if (truncatedEls.length > 0) {
    const sample = truncatedEls[0];
    pushInsight({
      ruleId: 'ux-text-truncation',
      category: 'viewport',
      severity: 'P2',
      confidence: 'high',
      title: `말줄임표(...) 없이 텍스트가 잘리는 요소 (${truncatedEls.length}건)`,
      selector: sample.selector,
      rect: sample.rect,
      elementIds: truncatedEls.map(el => el.id),
      actual: `'${(sample.name || '').slice(0, 30)}' 등 ${truncatedEls.length}개 요소 텍스트 잘림`,
      expected: 'text-overflow: ellipsis 및 툴팁(title) 또는 줄바꿈 처리',
      impact: '사용자가 데이터 이름이나 버튼 라벨이 끝까지 표시된 것으로 오해할 수 있습니다.',
      action: 'overflow: hidden 구간에 text-overflow: ellipsis와 전체 텍스트 툴팁을 추가하세요.',
      audience: ['dev'],
    });
  }

  // 3. Data Table Wide Scan Gap (dead whitespace between left text and right status/action columns)
  if (contentZone && contentZone.rect.width >= 760) {
    const rows = elements.filter(
      el =>
        (el.tag === 'tr' || el.role === 'row') &&
        el.rect.x >= contentZone.rect.x - 4 &&
        el.rect.width >= contentZone.rect.width * 0.8 &&
        el.rect.y > contentZone.rect.y + 20
    );
    const rowButtons = realButtons.filter(
      btn =>
        btn.rect.x >= contentZone.rect.x + contentZone.rect.width * 0.7 &&
        btn.rect.y >= contentZone.rect.y &&
        btn.rect.y <= contentZone.rect.y + contentZone.rect.height
    );
    if (rowButtons.length >= 4 && rows.length >= 4) {
      // Estimate typical left cell text span using longest non-button text inside content left half
      const leftTexts = elements.filter(
        el =>
          el.rect.x >= contentZone.rect.x &&
          el.rect.x < contentZone.rect.x + contentZone.rect.width * 0.4 &&
          el.rect.y >= contentZone.rect.y + 32 &&
          el.rect.y <= contentZone.rect.y + contentZone.rect.height - 20 &&
          el.name &&
          el.name.length >= 6 &&
          el.name.length <= 80 &&
          !['button', 'table'].includes(el.tag)
      );
      const firstActionX = Math.min(...rowButtons.map(b => b.rect.x));
      const estimatedTextEnd = leftTexts.length
        ? Math.max(
            ...leftTexts.slice(0, 10).map(el => el.rect.x + Math.min(el.rect.width, el.name.length * 9.5))
          )
        : contentZone.rect.x + 360;
      const deadGap = Math.round(firstActionX - estimatedTextEnd);
      if (deadGap >= 300) {
        pushInsight({
          ruleId: 'ux-table-scan-gap',
          category: 'layout',
          severity: 'P2',
          confidence: 'medium',
          title: `테이블 본문–우측 액션 간 시선 이동 공백 과다 (약 ${deadGap}px)`,
          selector: elements.find(e => e.rect === contentZone.rect)?.selector || 'table',
          rect: contentZone.rect,
          elementIds: rowButtons.map(b => b.id),
          actual: `테이블 폭 ${Math.round(contentZone.rect.width)}px 중 텍스트 끝~우측 액션 사이 빈 여백 약 ${deadGap}px`,
          expected: '행 정보와 상태·액션 열 사이 스캔 거리 최소화 또는 보조 메타 정보(유형·수정일) 배치',
          impact: '행의 좌측 항목명을 읽고 우측 끝 버튼까지 시선을 길게 이동해야 해 반복 처리 시 다른 행을 잘못 클릭할 위험이 커집니다.',
          action: '자료 열과 상태 열 사이에 유용한 메타 정보(파일 크기·등록일 등)를 배치하거나 테이블 최대 폭 제한 및 행 hover 강조를 강화하세요.',
          audience: ['pm', 'design'],
        });
      }
    }
  }

  // 4. Error / Failure row CTA visual hierarchy not differentiated from normal rows
  const errorBadges = elements.filter(
    el =>
      el.rect.x >= mainLeft &&
      el.name &&
      el.name.length <= 24 &&
      /(처리\s*실패|오류|에러|실패|지연|만료|위험|차단|fail|error)/i.test(el.name) &&
      !['button', 'h1', 'h2', 'tr', 'table', 'section', 'main'].includes(el.tag) &&
      el.rect.width <= 160 &&
      el.rect.height <= 40
  );
  if (errorBadges.length > 0 && contentZone) {
    const errBadge = errorBadges[0];
    const sameRowAction = realButtons.find(
      btn =>
        Math.abs(btn.rect.y + btn.rect.height / 2 - (errBadge.rect.y + errBadge.rect.height / 2)) <= 16 &&
        btn.rect.x > errBadge.rect.x
    );
    const otherRowActions = realButtons.filter(
      btn =>
        sameRowAction &&
        btn.id !== sameRowAction.id &&
        Math.abs(btn.rect.x - sameRowAction.rect.x) <= 20 &&
        Math.abs(btn.rect.y - sameRowAction.rect.y) >= 24
    );
    if (
      sameRowAction &&
      otherRowActions.length >= 2 &&
      (sameRowAction.styles?.['background-color'] || '') === (otherRowActions[0].styles?.['background-color'] || '') &&
      (sameRowAction.styles?.['border-color'] || '') === (otherRowActions[0].styles?.['border-color'] || '')
    ) {
      pushInsight({
        ruleId: 'ux-error-action-hierarchy',
        category: 'hierarchy',
        severity: 'P2',
        confidence: 'medium',
        title: `긴급·오류 상태('${errBadge.name}') 행의 액션 버튼 위계 미분리`,
        selector: sameRowAction.selector,
        rect: sameRowAction.rect,
        elementIds: [errBadge.id, sameRowAction.id],
        actual: `'${errBadge.name}' 행의 '${sameRowAction.name}' 버튼이 일반 행('${otherRowActions[0].name}') 버튼과 동일한 스타일`,
        expected: '실패·오류 상태 행의 조치 버튼은 시각적 강조(톤/아이콘/배경)로 우선 처리 대상임을 명확히 구분',
        impact: '운영자가 즉시 해결해야 할 실패 건이 일반 대기 목록 속에 묻혀 문제 대응이 지연될 수 있습니다.',
        action: `오류 행의 '${sameRowAction.name}' 버튼에 danger-soft 또는 primary-outline 톤을 적용하고, 필요 시 실패 건 상단 필터 칩을 제공하세요.`,
        audience: ['pm', 'design', 'dev'],
      });
    }
  }

  // 5. Primary CTA Balance
  if (primaryCtas.length >= 4) {
    pushInsight({
      ruleId: 'ux-cta-overcrowding',
      category: 'hierarchy',
      severity: 'P2',
      confidence: 'medium',
      title: `첫 화면 내 강조(Primary) 버튼 과다 (${primaryCtas.length}개)`,
      selector: primaryCtas[0].selector,
      rect: primaryCtas[0].rect,
      elementIds: primaryCtas.map(b => b.id),
      actual: `강조 배경색 버튼 ${primaryCtas.length}개 동시 노출`,
      expected: '화면당 핵심 Primary CTA 1~2개 유지, 나머지는 Secondary/Ghost로 위계 분리',
      impact: '강조 버튼이 여러 곳에 분산되어 사용자가 이 화면에서 가장 먼저 해야 할 핵심 행동을 즉각 파악하기 어렵습니다.',
      action: '가장 핵심적인 완료/생성 액션 1개만 Primary로 남기고 보조 액션은 Outline/Soft 톤으로 낮추세요.',
      audience: ['design', 'pm'],
    });
  }

  // 6. Button Height Fragmentation (single screen)
  if (buttonHeights.length >= 4) {
    const breakdown = buttonHeights.map(b => `${b.height}px(${b.count})`).join(' · ');
    pushInsight({
      ruleId: 'ux-button-height-fragmentation',
      category: 'consistency',
      severity: 'P2',
      confidence: 'medium',
      title: `단일 화면 내 버튼 높이 체계 파편화 (${buttonHeights.length}종 혼재)`,
      selector: realButtons[0]?.selector || 'button',
      rect: realButtons[0]?.rect || null,
      elementIds: realButtons.slice(0, 20).map(b => b.id),
      actual: `실측 버튼 높이 분포: ${breakdown}`,
      expected: '화면 내 버튼 높이 규격을 2~3단계(예: 32px sm / 40px md)로 통일',
      impact: '동일 화면에서 버튼 규격이 제각각이면 컴포넌트 일관성과 신뢰감이 떨어지고 유지보수 비용이 증가합니다.',
      action: '디자인 시스템 Button 컴포넌트의 표준 size(sm/md)로 통합해 임의 padding/height를 제거하세요.',
      audience: ['design', 'dev'],
    });
  }

  // 7. Typography Hierarchy (H1 vs Body ratio)
  if (h1 && h1Size && bodyFontSize && h1Size / bodyFontSize < 1.35) {
    pushInsight({
      ruleId: 'ux-type-hierarchy',
      category: 'hierarchy',
      severity: 'P2',
      confidence: 'medium',
      title: `제목(H1)과 본문 글자 크기 대비 부족 (${h1Size}px vs ${bodyFontSize}px)`,
      selector: h1.selector,
      rect: h1.rect,
      elementIds: [h1.id],
      actual: `H1 ${h1Size}px / 본문 ${bodyFontSize}px (비율 ${(h1Size / bodyFontSize).toFixed(2)}x)`,
      expected: '화면 제목은 본문 대비 최소 1.4x 이상(예: 본문 14px → 제목 20~24px)',
      impact: '화면 진입 시 페이지 제목과 본문 정보의 시각적 계층이 약해 현재 위치 인지가 느려집니다.',
      action: '페이지 H1 토큰을 20px~24px(font-weight: 600~700)로 상향해 시선 진입점을 명확히 하세요.',
      audience: ['design', 'dev'],
    });
  }

  // 8. Isolated low-affordance link floating below table/pagination
  if (contentZone) {
    const belowBottom = paginationZone
      ? Math.max(contentZone.rect.y + contentZone.rect.height, paginationZone.rect.y + paginationZone.rect.height)
      : contentZone.rect.y + contentZone.rect.height;
    const isolatedLinks = elements.filter(
      el =>
        el.tag === 'a' &&
        el.rect.x >= mainLeft &&
        el.rect.y >= belowBottom + 8 &&
        el.rect.y <= vpH &&
        el.rect.height < 28 &&
        el.name
    );
    if (isolatedLinks.length === 1) {
      const link = isolatedLinks[0];
      pushInsight({
        ruleId: 'ux-isolated-footer-link',
        category: 'layout',
        severity: 'P2',
        confidence: 'low',
        title: `테이블 하단에 동떨어진 보조 링크('${link.name}') 배치 검토`,
        selector: link.selector,
        rect: link.rect,
        elementIds: [link.id],
        actual: `'${link.name}' (${Math.round(link.rect.width)}×${Math.round(link.rect.height)}px, 테이블 하단 ${Math.round(link.rect.y - belowBottom)}px 아래 단독 배치)`,
        expected: '관련 탭·헤더 보조 액션 또는 충분한 클릭 영역(≥28px)을 갖춘 명시적 액션 버튼으로 연결',
        impact: '테이블 카드 바깥 하단에 작은 텍스트 링크만 단독으로 놓여 발견성과 클릭 편의성이 떨어집니다.',
        action: `'${link.name}' 기능을 상단 탭/헤더 보조 버튼으로 통합하거나 아이콘+패딩을 추가해 시각적 연결성을 높이세요.`,
        audience: ['pm', 'design'],
      });
    }
  }

  // Group raw findings by ruleId into Root-Cause Cards (eliminates 32x duplicate card spam!)
  const isLegacyMinBoundSatisfied = f => {
    const actMatch = String(f.actual || '').match(/^(min-height|min-width):\s*(auto|none|(-?\d*\.?\d+)px)$/i);
    const expMatch = String(f.expected || '').match(/^(min-height|min-width):\s*(-?\d*\.?\d+)px(?:\s*\(±(\d*\.?\d+)px\))?/i);
    if (!actMatch || !expMatch) return false;
    const prop = actMatch[1].toLowerCase();
    const expectedNum = parseFloat(expMatch[2]);
    const tol = expMatch[3] ? parseFloat(expMatch[3]) : 0;
    const actualNum =
      actMatch[3] !== undefined
        ? parseFloat(actMatch[3])
        : prop === 'min-height'
          ? f.rect?.height
          : f.rect?.width;
    return typeof actualNum === 'number' && Number.isFinite(actualNum) && actualNum >= expectedNum - tol;
  };
  const rawFindings = (run.findings || [])
    .filter(f => !isLegacyMinBoundSatisfied(f))
    .map(enrichFindingGuidance);
  const activeFindings = rawFindings.filter(f => f.status !== 'waived' && f.triage !== 'false-positive');
  const waivedFindings = rawFindings.filter(f => f.status === 'waived' || f.triage === 'false-positive');

  const groupMap = new Map();
  for (const f of activeFindings) {
    const key = f.ruleId || f.id;
    if (!groupMap.has(key)) {
      const normalizedTitle =
        key === 'target-size-review'
          ? '24px 미만 작은 클릭 영역 검토'
          : key === 'layout-overlap'
            ? '인터랙티브 요소 바운딩 박스 겹침'
            : key === 'layout-row-align'
              ? '동일 행 컨트롤 세로 중심선 어긋남'
              : f.title;
      groupMap.set(key, {
        id: `group:${key}`,
        ruleId: f.ruleId,
        title: normalizedTitle,
        category: f.category || 'consistency',
        severity: f.severity || 'P2',
        confidence: f.confidence || 'medium',
        source: f.source || 'measurement',
        impact: f.impact,
        action: f.action,
        audience: f.audience || ['design', 'dev'],
        actual: f.actual,
        expected: f.expected,
        selector: f.selector,
        rect: f.rect || null,
        items: [],
        elementIds: [],
        triage: f.triage || 'unreviewed',
        status: f.status || 'open',
      });
    }
    const g = groupMap.get(key);
    g.items.push(f);
    if (f.severity === 'P0' || (f.severity === 'P1' && g.severity === 'P2')) g.severity = f.severity;
    if (f.triage === 'confirmed') g.triage = 'confirmed';
    const matchedEl = elements.find(el => el.selector === f.selector);
    if (matchedEl && !g.elementIds.includes(matchedEl.id)) g.elementIds.push(matchedEl.id);
  }

  // Merge active UX heuristic insights into the unified rootCauseGroups
  const activeUxInsights = uxInsights.filter(u => u.status !== 'waived');
  for (const insight of activeUxInsights) {
    groupMap.set(insight.ruleId, {
      ...insight,
      count: insight.elementIds?.length || 1,
      items: [insight],
    });
  }

  const severityOrder = { P0: 0, P1: 1, P2: 2 };
  const confidenceOrder = { high: 0, medium: 1, low: 2 };
  const rootCauseGroups = [...groupMap.values()]
    .map(g => ({ ...g, count: g.items.length }))
    .sort((a, b) => {
      const sDiff = (severityOrder[a.severity] ?? 2) - (severityOrder[b.severity] ?? 2);
      if (sDiff !== 0) return sDiff;
      const cDiff = (confidenceOrder[a.confidence] ?? 1) - (confidenceOrder[b.confidence] ?? 1);
      if (cDiff !== 0) return cDiff;
      return b.count - a.count;
    });

  // Compute 6-Dimension Health Summary (honest, evidence-based)
  const calcDim = (id, label, filterFn, tested = true) => {
    if (!tested) {
      return { id, label, status: 'untested', score: null, count: 0, summary: '미지정 · 미측정' };
    }
    const matched = rootCauseGroups.filter(filterFn);
    const blockers = matched.filter(g => g.severity === 'P0' || (g.severity === 'P1' && g.confidence === 'high')).length;
    const majors = matched.filter(g => g.severity === 'P1' && g.confidence !== 'high').length;
    const minors = matched.length - blockers - majors;
    const penalty = blockers * 28 + majors * 16 + minors * 8;
    const score = Math.max(20, Math.min(100, 100 - penalty));
    const status = blockers > 0 ? 'critical' : matched.length > 0 ? 'attention' : 'good';
    const summary =
      matched.length === 0
        ? '특이사항 없음'
        : blockers > 0
          ? `핵심 보정 ${blockers}건 포함 총 ${matched.length}건`
          : `개선 포인트 ${matched.length}건`;
    return { id, label, status, score, count: matched.length, summary };
  };

  const dimensions = [
    calcDim('viewport', '뷰포트 · 잘림', g => g.category === 'viewport'),
    calcDim('hierarchy', '시각 위계 · CTA', g => g.category === 'hierarchy'),
    calcDim('layout', '구역 · 배치 · 밀도', g => g.category === 'layout'),
    calcDim('consistency', '컴포넌트 일관성', g => g.category === 'consistency'),
    calcDim('accessibility', '접근성 · 조작성', g => g.category === 'accessibility'),
    calcDim(
      'pattern',
      '업무 패턴 정합성',
      g => g.category === 'pattern',
      Boolean(run.patternMatch?.assigned)
    ),
  ];

  const scoredDims = dimensions.filter(d => typeof d.score === 'number');
  const healthScore = scoredDims.length
    ? Math.round(scoredDims.reduce((sum, d) => sum + d.score, 0) / scoredDims.length)
    : null;

  // Build crisp Korean Executive Summary for this screen
  const highPriority = rootCauseGroups.filter(g => g.severity === 'P0' || g.severity === 'P1');
  const topTitles = rootCauseGroups
    .slice(0, 2)
    .map(g => g.title.replace(/\s*\(\d+건\)$/, ''))
    .join(', ');
  const SHORT_ZONE_NAMES = {
    sidebar: 'GNB',
    topbar: '상단 바',
    'page-header': '헤더·CTA',
    tabs: '탭',
    toolbar: '검색·필터',
    content: '본문·테이블',
    pagination: '페이지네이션',
  };
  const zoneLabels = zones.map(z => SHORT_ZONE_NAMES[z.id] || z.label).slice(0, 5).join(' · ');
  const executiveSummary =
    rootCauseGroups.length === 0
      ? `'${run.title || run.url}' 화면은 ${vpW}×${vpH} 기준 주요 자동·휴리스틱 점검에서 특이사항이 발견되지 않았습니다. 수동 체크리스트(권한·오류복구·키보드 흐름)만 최종 확인하세요.`
      : highPriority.length > 0
        ? `${zoneLabels ? `${zoneLabels} 구조의 화면에서 ` : ''}우선 해결이 필요한 핵심 이슈 ${highPriority.length}건 포함 총 ${rootCauseGroups.length}개 원인 그룹이 진단되었습니다. 가장 시급한 항목은 '${topTitles}'입니다.`
        : `${zoneLabels ? `${zoneLabels} 구조가 전반적으로 안정적이며, ` : ''}치명적 결함 없이 UX 완성도를 높일 개선 기회 ${rootCauseGroups.length}건(${topTitles})이 도출되었습니다.`;

  return {
    healthScore,
    executiveSummary,
    dimensions,
    zones,
    inventory: {
      h1Size,
      bodyFontSize,
      buttonHeights,
      primaryCtaCount: primaryCtas.length,
      elementCount: elements.length,
      cssVariableCount: (run.cssVariables || []).length,
    },
    rootCauseGroups,
    uxInsights,
    counts: {
      activeGroups: rootCauseGroups.length,
      highPriorityGroups: highPriority.length,
      uxInsightCount: activeUxInsights.length,
      waivedCount: waivedFindings.length + uxInsights.filter(u => u.status === 'waived').length,
    },
  };
}

/**
 * Aggregates all captured screens in a project into a Project-Level Executive Dashboard & Cross-Screen Drift Matrix.
 */
export function buildProjectOverview(project, allRuns = []) {
  const projectRuns = allRuns.filter(r => r.projectId === project.id && !r.previewOf);
  const screens = project.screens || [];

  const screenEntries = screens.map(screen => {
    const latestRun =
      (screen.lastRunId && projectRuns.find(r => r.id === screen.lastRunId)) ||
      projectRuns
        .filter(r => r.screenId === screen.id || r.url === screen.url)
        .sort((a, b) => new Date(b.capturedAt) - new Date(a.capturedAt))[0] ||
      null;

    if (!latestRun) {
      return {
        screenId: screen.id,
        name: screen.name,
        url: screen.url,
        patternId: screen.patternId || '',
        captured: false,
        verdict: 'NOT_TESTED',
        healthScore: null,
        viewport: null,
        capturedAt: null,
        runId: null,
        topIssue: '아직 수집되지 않은 화면',
        counts: { activeGroups: 0, highPriorityGroups: 0, waivedCount: 0 },
        inventory: null,
        dimensions: [],
        rootCauseGroups: [],
      };
    }

    const ux = analyzeScreenUx(latestRun, project);
    const topGroup = ux.rootCauseGroups[0] || null;
    return {
      screenId: screen.id,
      name: screen.name || latestRun.title || screen.url,
      url: latestRun.url || screen.url,
      patternId: screen.patternId || latestRun.screenPatternId || '',
      captured: true,
      verdict: latestRun.verdict,
      healthScore: ux.healthScore,
      viewport: latestRun.viewport,
      capturedAt: latestRun.capturedAt,
      runId: latestRun.id,
      executiveSummary: ux.executiveSummary,
      topIssue: topGroup ? topGroup.title : '자동·휴리스틱 이슈 없음',
      counts: ux.counts,
      inventory: ux.inventory,
      dimensions: ux.dimensions,
      rootCauseGroups: ux.rootCauseGroups,
    };
  });

  const captured = screenEntries.filter(s => s.captured);

  // Aggregate recurring issues across screens
  const recurringMap = new Map();
  for (const sc of captured) {
    for (const g of sc.rootCauseGroups) {
      const key = g.ruleId || g.title;
      if (!recurringMap.has(key)) {
        recurringMap.set(key, {
          id: `cross:${key}`,
          ruleId: g.ruleId,
          title: g.title.replace(/\s*\(\d+건\)$/, ''),
          category: g.category,
          severity: g.severity,
          confidence: g.confidence,
          impact: g.impact,
          action: g.action,
          audience: g.audience,
          screens: [],
          totalOccurrences: 0,
        });
      }
      const entry = recurringMap.get(key);
      entry.screens.push({ screenId: sc.screenId, name: sc.name, runId: sc.runId, count: g.count });
      entry.totalOccurrences += g.count;
      if (g.severity === 'P0' || (g.severity === 'P1' && entry.severity === 'P2')) entry.severity = g.severity;
    }
  }

  const severityOrder = { P0: 0, P1: 1, P2: 2 };
  const crossScreenInsights = [...recurringMap.values()].sort((a, b) => {
    const sDiff = (severityOrder[a.severity] ?? 2) - (severityOrder[b.severity] ?? 2);
    if (sDiff !== 0) return sDiff;
    if (b.screens.length !== a.screens.length) return b.screens.length - a.screens.length;
    return b.totalOccurrences - a.totalOccurrences;
  });

  // Detect Cross-Screen Design Drift (inconsistencies across pages!)
  const driftAlerts = [];
  const h1Values = captured
    .filter(s => s.inventory?.h1Size)
    .map(s => ({ name: s.name, value: s.inventory.h1Size }));
  const uniqueH1 = [...new Set(h1Values.map(v => v.value))].sort((a, b) => a - b);
  if (uniqueH1.length >= 2 && uniqueH1[uniqueH1.length - 1] - uniqueH1[0] >= 4) {
    driftAlerts.push({
      id: 'drift:h1-size',
      title: `화면 간 제목(H1) 크기 불일치 (${uniqueH1.join('px / ')}px)`,
      impact: '메뉴를 이동할 때마다 페이지 제목 크기가 달라져 서비스 전체의 디자인 일관성이 흔들립니다.',
      action: '공통 PageHeader 컴포넌트 또는 단일 H1 타이포 토큰으로 모든 화면의 제목 크기를 통일하세요.',
      detail: h1Values.map(v => `${v.name}: ${v.value}px`).join(' · '),
    });
  }

  const primaryButtonHeights = captured
    .filter(s => s.inventory?.buttonHeights?.length)
    .map(s => ({ name: s.name, topHeight: s.inventory.buttonHeights[0].height }));
  const uniqueTopBtn = [...new Set(primaryButtonHeights.map(v => v.topHeight))].sort((a, b) => a - b);
  if (uniqueTopBtn.length >= 2 && uniqueTopBtn[uniqueTopBtn.length - 1] - uniqueTopBtn[0] >= 4) {
    driftAlerts.push({
      id: 'drift:button-height',
      title: `화면별 주력 버튼 높이 불일치 (${uniqueTopBtn.join('px / ')}px)`,
      impact: '화면마다 기본 버튼 높이가 달라 사용자가 조작 리듬의 이질감을 느낍니다.',
      action: '프로젝트 기본 Button size 규격을 1개로 확정하고 화면별 임의 height 오버라이드를 제거하세요.',
      detail: primaryButtonHeights.map(v => `${v.name}: ${v.topHeight}px`).join(' · '),
    });
  }

  // Average dimension scores across captured screens
  const dimIds = [
    ['viewport', '뷰포트 · 잘림'],
    ['hierarchy', '시각 위계 · CTA'],
    ['layout', '구역 · 배치 · 밀도'],
    ['consistency', '컴포넌트 일관성'],
    ['accessibility', '접근성 · 조작성'],
    ['pattern', '업무 패턴 정합성'],
  ];
  const dimensionSummary = dimIds.map(([id, label]) => {
    const samples = captured
      .map(s => s.dimensions.find(d => d.id === id))
      .filter(d => d && typeof d.score === 'number');
    const avg = samples.length
      ? Math.round(samples.reduce((sum, d) => sum + d.score, 0) / samples.length)
      : null;
    const totalIssues = samples.reduce((sum, d) => sum + (d.count || 0), 0);
    return {
      id,
      label,
      score: avg,
      issueCount: totalIssues,
      status:
        avg === null ? 'untested' : avg < 75 ? 'critical' : avg < 92 || totalIssues > 0 ? 'attention' : 'good',
    };
  });

  const avgHealth = captured.length
    ? Math.round(
        captured.reduce((sum, s) => sum + (s.healthScore ?? 100), 0) / captured.length
      )
    : null;

  const priorityScreens = [...screenEntries].sort((a, b) => {
    if (a.captured !== b.captured) return a.captured ? -1 : 1;
    if (b.counts.highPriorityGroups !== a.counts.highPriorityGroups) {
      return b.counts.highPriorityGroups - a.counts.highPriorityGroups;
    }
    return (a.healthScore ?? 101) - (b.healthScore ?? 101);
  });

  return {
    projectId: project.id,
    projectName: project.name,
    generatedAt: new Date().toISOString(),
    summary: {
      totalScreens: screens.length,
      capturedScreens: captured.length,
      uncapturedScreens: screens.length - captured.length,
      avgHealth,
      highPriorityCount: captured.reduce((s, x) => s + x.counts.highPriorityGroups, 0),
      totalIssueGroups: crossScreenInsights.length,
      driftCount: driftAlerts.length,
    },
    dimensionSummary,
    crossScreenInsights,
    driftAlerts,
    priorityScreens,
  };
}

/**
 * Generates dual-purpose Action Briefs:
 * - audience = 'team': Stakeholder / PM / Designer UX Review Report
 * - audience = 'agent': Ready-to-paste Engineering & AI Coding Agent Fix Prompt
 */
export function buildActionBrief(project, runs = [], options = {}) {
  const audience = options.audience === 'team' ? 'team' : 'agent';
  const selectedRuleIds = Array.isArray(options.ruleIds) && options.ruleIds.length
    ? new Set(options.ruleIds)
    : null;
  const selectedScreenIds = Array.isArray(options.screenIds) && options.screenIds.length
    ? new Set(options.screenIds)
    : null;

  const overview = buildProjectOverview(project, runs);
  const targetScreens = overview.priorityScreens.filter(
    s => s.captured && (!selectedScreenIds || selectedScreenIds.has(s.screenId))
  );

  const filterGroups = groups =>
    selectedRuleIds ? groups.filter(g => selectedRuleIds.has(g.ruleId)) : groups;

  if (audience === 'team') {
    const dimTable = [
      '| UX 진단 영역 | 평균 지수 | 감지 건수 | 상태 |',
      '| --- | ---: | ---: | --- |',
      ...overview.dimensionSummary.map(
        d =>
          `| ${d.label} | ${d.score === null ? '미측정' : `${d.score}점`} | ${d.issueCount}건 | ${d.status === 'critical' ? '우선 개선' : d.status === 'attention' ? '개선 권장' : d.status === 'good' ? '양호' : '미지정'} |`
      ),
    ].join('\n');

    const crossItems = filterGroups(overview.crossScreenInsights).slice(0, 10);
    const crossMd = crossItems.length
      ? crossItems
          .map(
            (item, idx) =>
              `### ${idx + 1}. [${item.severity}] ${item.title} (${item.screens.length}개 화면 공통)\n- **영향 범위:** ${item.screens.map(s => s.name).join(', ')}\n- **사용자 영향:** ${item.impact}\n- **권장 개선안:** ${item.action}`
          )
          .join('\n\n')
      : '- 선택된 공통 UX 개선 항목이 없습니다.';

    const driftMd = overview.driftAlerts.length
      ? overview.driftAlerts
          .map(d => `- **${d.title}**\n  - 영향: ${d.impact}\n  - 개선: ${d.action}\n  - 실측: ${d.detail}`)
          .join('\n')
      : '- 수집된 화면 간 주요 디자인 토큰·규격 편차가 감지되지 않았습니다.';

    const screenMd = targetScreens
      .map(sc => {
        const groups = filterGroups(sc.rootCauseGroups);
        const body = groups.length
          ? groups
              .map(
                (g, i) =>
                  `${i + 1}. **[${g.severity}] ${g.title}**\n   - 실측: ${g.actual || '-'}\n   - 영향: ${g.impact}\n   - 개선: ${g.action}`
              )
              .join('\n')
          : '- 선택된 개선 항목 없음';
        return `### ${sc.name} (\`${sc.viewport?.width}×${sc.viewport?.height}\` · UX 지수 ${sc.healthScore ?? '-'}점)\n- URL: ${sc.url}\n- 요약: ${sc.executiveSummary || sc.topIssue}\n\n${body}`;
      })
      .join('\n\n');

    return {
      audience: 'team',
      title: `${project.name} — UI/UX 종합 진단 및 개선 리포트`,
      markdown: [
        `# ${project.name} — UI/UX 종합 진단 리포트`,
        '',
        `- **기준 URL:** ${project.baseUrl}`,
        `- **수집 현황:** ${overview.summary.capturedScreens} / ${overview.summary.totalScreens}개 화면 수집 완료`,
        `- **프로젝트 UX 평균 지수:** ${overview.summary.avgHealth ?? '-'}점`,
        `- **생성 시각:** ${overview.generatedAt}`,
        '',
        '## 1. 6대 UX 영역 종합 진단',
        dimTable,
        '',
        '## 2. 최우선 개선 과제 (크로스-스크린 공통)',
        crossMd,
        '',
        '## 3. 화면 간 디자인 일관성 편차',
        driftMd,
        '',
        '## 4. 화면별 상세 진단',
        screenMd || '- 수집된 화면이 없습니다.',
        '',
      ].join('\n'),
    };
  }

  // Audience: AI Coding Agent / Developer execution prompt
  const libs = (project.libraries || []).map(l => `${l.name}@${l.version}`).join(', ') || '미등록';
  const taskBlocks = [];
  let taskIndex = 1;

  for (const sc of targetScreens) {
    const groups = filterGroups(sc.rootCauseGroups);
    if (!groups.length) continue;
    const itemsMd = groups
      .map(g => {
        const idx = taskIndex++;
        const selectors = [
          ...new Set((g.items || []).map(x => x.selector).filter(Boolean)),
        ].slice(0, 5);
        return [
          `### 작업 ${idx}. [${g.severity}] ${g.title} (\`${g.ruleId}\`)`,
          `- **대상 화면:** ${sc.name} (\`${sc.url}\`, ${sc.viewport?.width}×${sc.viewport?.height})`,
          selectors.length ? `- **대상 선택자 (${g.count}건):** ${selectors.map(s => `\`${s}\``).join(', ')}` : null,
          g.actual ? `- **현재 실측:** ${g.actual}` : null,
          g.expected ? `- **목표 기준:** ${g.expected}` : null,
          `- **수정 지침:** ${g.action}`,
        ]
          .filter(Boolean)
          .join('\n');
      })
      .join('\n\n');
    taskBlocks.push(itemsMd);
  }

  const promptMarkdown = [
    `# UI/UX 수정 작업 지시서 — ${project.name}`,
    '',
    '아래 실측 근거를 바탕으로 대상 프로젝트의 UI/UX 및 마크업·스타일을 수정해 주세요.',
    '',
    '## 작업 컨텍스트',
    `- **로컬 소스 경로:** ${project.directory || '(프로젝트 루트에서 라우트 경로로 해당 페이지 파일을 탐색하세요)'}`,
    `- **대상 URL:** ${project.baseUrl}`,
    `- **등록 디자인 라이브러리:** ${libs}`,
    '- **수정 원칙:**',
    '  1. 임시 인라인 스타일 덧씌우기보다 기존 디자인 시스템 컴포넌트·토큰·레이아웃 구조를 우선 수정하세요.',
    '  2. 기존 기능과 무관한 파일은 건드리지 말고, 수정 범위를 최소한으로 유지하세요.',
    '  3. 수정 후 동일 URL과 뷰포트에서 Audit Studio로 재수집해 해소 여부를 검증합니다.',
    '',
    '## 실행할 수정 작업 목록',
    taskBlocks.length ? taskBlocks.join('\n\n') : '- 선택된 수정 작업이 없습니다.',
    '',
    overview.driftAlerts.length
      ? `## 화면 간 공통 일관성 보정\n${overview.driftAlerts.map(d => `- **${d.title}:** ${d.action} (${d.detail})`).join('\n')}\n`
      : '',
  ].join('\n');

  return {
    audience: 'agent',
    title: `${project.name} — AI · 개발 수정 프롬프트`,
    taskCount: taskIndex - 1,
    markdown: promptMarkdown,
  };
}
