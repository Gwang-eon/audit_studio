import { SCREEN_PATTERNS } from './templates.mjs';

export const DEFAULT_PATTERN_RULES = {
  'PAT-01': {
    summary: '검색·필터 툴바와 목록/테이블, 행 단위 액션이 분리된 기본 목록 화면',
    slots: [
      { id: 'heading', label: '화면 제목', selector: 'h1, h2', required: true },
      { id: 'search', label: '검색·필터 입력', selector: 'input[type="search"], input[type="text"], [role="search"]', required: false },
      { id: 'collection', label: '목록 또는 테이블', selector: 'table, [role="grid"], [role="table"], [role="list"]', required: true },
      { id: 'actions', label: '상단/행 액션 버튼', selector: 'button, [role="button"]', required: true },
      { id: 'pagination', label: '페이지네이션', selector: '[aria-label*="page"], [aria-label*="페이지"], nav[aria-label*="pagination"]', required: false },
    ],
    layoutRules: [
      { id: 'heading-above-collection', label: '화면 제목은 목록/테이블 상단에 배치', type: 'above', from: 'heading', to: 'collection' },
      { id: 'search-above-collection', label: '검색·필터 영역은 목록/테이블 상단에 배치', type: 'above', from: 'search', to: 'collection' },
      { id: 'pagination-below-collection', label: '페이지네이션은 목록/테이블 하단에 배치', type: 'below', from: 'pagination', to: 'collection' },
    ],
  },
  'PAT-02': {
    summary: '카드·갤러리 그리드 기반 목록 화면',
    slots: [
      { id: 'heading', label: '화면 제목', selector: 'h1, h2', required: true },
      { id: 'cards', label: '카드/아티클 영역', selector: 'article, [data-ds-component*="Card"], section', required: true },
      { id: 'actions', label: '카드/상단 액션', selector: 'button, a', required: true },
    ],
    layoutRules: [
      { id: 'heading-above-cards', label: '화면 제목은 카드 목록 상단에 배치', type: 'above', from: 'heading', to: 'cards' },
    ],
  },
  'PAT-07': {
    summary: '명확한 라벨·입력 필드·단일 Primary 제출 액션을 갖춘 입력 폼 화면',
    slots: [
      { id: 'form', label: '폼 컨테이너', selector: 'form, fieldset', required: true },
      { id: 'inputs', label: '입력 컨트롤', selector: 'input, select, textarea', required: true },
      { id: 'labels', label: '필드 라벨', selector: 'label', required: true },
      { id: 'submit', label: '저장/제출 버튼', selector: 'button', required: true },
    ],
    layoutRules: [
      { id: 'labels-near-inputs', label: '필드 라벨은 입력 컨트롤 상단 또는 좌측에 배치', type: 'above-or-left', from: 'labels', to: 'inputs' },
      { id: 'submit-below-or-header', label: '제출 액션은 폼 입력 하단 또는 상단 헤더에 배치', type: 'below', from: 'submit', to: 'inputs', optional: true },
    ],
  },
  'PAT-09': {
    summary: '탭 또는 카테고리 네비게이션으로 구분된 설정 화면',
    slots: [
      { id: 'tabs', label: '탭/카테고리 네비게이션', selector: '[role="tablist"], nav', required: true },
      { id: 'controls', label: '설정 입력 컨트롤', selector: 'input, select, textarea, button', required: true },
    ],
    layoutRules: [
      { id: 'tabs-before-controls', label: '탭/카테고리는 설정 컨트롤 상단 또는 좌측에 배치', type: 'above-or-left', from: 'tabs', to: 'controls' },
    ],
  },
  'PAT-11': {
    summary: '목록에서 항목을 선택하면 우측 드로어/패널로 상세를 여는 화면',
    slots: [
      { id: 'collection', label: '마스터 목록', selector: 'table, [role="list"], nav, aside', required: true },
      { id: 'detail', label: '상세 드로어/패널', selector: '[role="dialog"], aside, section', required: true },
    ],
    layoutRules: [
      { id: 'list-left-of-detail', label: '마스터 목록은 상세 패널 좌측에 배치', type: 'left-of', from: 'collection', to: 'detail' },
    ],
  },
  'PAT-15': {
    summary: '마스터 목록 + 상세 + 하위 목록(1:N:M) 복합 분할 화면',
    slots: [
      { id: 'nav', label: '마스터 목록/네비게이션', selector: 'aside, nav', required: true },
      { id: 'main', label: '상세 본문', selector: 'main, section', required: true },
      { id: 'sublist', label: '하위 테이블/목록', selector: 'table, [role="grid"], [role="list"]', required: false },
    ],
    layoutRules: [
      { id: 'nav-left-of-main', label: '사이드/마스터 네비게이션은 메인 본문 좌측에 배치', type: 'left-of', from: 'nav', to: 'main' },
    ],
  },
  'PAT-24': {
    summary: 'KPI 요약 지표와 현황 카드·목록이 배치된 대시보드 화면',
    slots: [
      { id: 'heading', label: '대시보드 제목', selector: 'h1, h2', required: true },
      { id: 'cards', label: 'KPI / 요약 카드', selector: 'article, section, [data-ds-component*="Card"]', required: true },
      { id: 'nav', label: '글로벌/사이드 네비게이션', selector: 'header, nav, aside', required: true },
    ],
    layoutRules: [
      { id: 'heading-above-cards', label: '대시보드 제목은 요약 카드 상단에 배치', type: 'above', from: 'heading', to: 'cards' },
    ],
  },
  'PAT-28': {
    summary: '캔버스 작업 영역과 툴바·플로팅/도킹 패널로 구성된 워크벤치 화면',
    slots: [
      { id: 'topbar', label: '상단 헤더', selector: 'header', required: true },
      { id: 'toolbar', label: '작업 툴바', selector: '[role="toolbar"]', required: true },
      { id: 'canvas', label: '메인 캔버스 영역', selector: 'main', required: true },
      { id: 'panels', label: '보조 작업 패널', selector: 'aside, [role="region"]', required: true },
    ],
    layoutRules: [
      { id: 'topbar-above-toolbar', label: '상단 헤더는 작업 툴바 위에 배치', type: 'above', from: 'topbar', to: 'toolbar' },
      { id: 'toolbar-above-canvas', label: '작업 툴바는 메인 캔버스 상단에 배치', type: 'above', from: 'toolbar', to: 'canvas' },
    ],
  },
};

function matchesSimpleSelector(element, selectorList) {
  const parts = String(selectorList || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

  return parts.some(part => {
    if (part.startsWith('#')) {
      return element.selector === part || element.selector.endsWith(` ${part}`);
    }
    if (part.startsWith('.')) {
      return element.selector.includes(part);
    }
    const roleMatch = part.match(/^\[role="([^"]+)"\]$/);
    if (roleMatch) return element.role === roleMatch[1];

    const dsMatch = part.match(/^\[data-ds-component\*="([^"]+)"\]$/);
    if (dsMatch) return (element.component || '').includes(dsMatch[1]);

    const ariaMatch = part.match(/^([a-z0-9]+)?\[aria-label\*="([^"]+)"\]$/i);
    if (ariaMatch) {
      const [, reqTag, needle] = ariaMatch;
      if (reqTag && element.tag !== reqTag.toLowerCase()) return false;
      // Never confuse table data rows/cells containing file names like "80Page.pdf" with aria-label navigation landmarks.
      if (
        ['td', 'tr', 'th', 'li', 'p'].includes(element.tag) ||
        ['row', 'cell', 'gridcell', 'rowgroup'].includes(element.role)
      ) {
        return false;
      }
      const name = (element.name || '').trim();
      if (!name || name.length > 48) return false;
      if (/\.(pdf|docx?|xlsx?|csv|txt|png|jpe?g)\b/i.test(name)) return false;
      const isControlOrLandmark = ['nav', 'button', 'a', 'select'].includes(element.tag) || ['navigation', 'button'].includes(element.role);
      if (!isControlOrLandmark) return false;
      return name.toLowerCase().includes(needle.toLowerCase());
    }

    const attrMatch = part.match(/^([a-z0-9]+)\[type="([^"]+)"\]$/i);
    if (attrMatch) {
      return element.tag === attrMatch[1].toLowerCase();
    }

    if (/^[a-z0-9]+$/i.test(part)) {
      return element.tag === part.toLowerCase();
    }
    return element.selector.includes(part);
  });
}

function evaluateSpatialRelation(type, a, b) {
  const tol = 12;
  if (type === 'above') {
    const ok = a.y < b.y + tol && a.y + a.height <= b.y + b.height + tol;
    return {
      pass: ok,
      actual: `y=${Math.round(a.y)}px (대상 y=${Math.round(b.y)}px)`,
      expected: `상단 배치 (y < ${Math.round(b.y)}px)`,
    };
  }
  if (type === 'below') {
    const ok = a.y >= b.y + b.height - 24;
    return {
      pass: ok,
      actual: `y=${Math.round(a.y)}px (대상 하단 ${Math.round(b.y + b.height)}px)`,
      expected: `하단 배치 (y >= ${Math.round(b.y + b.height - 24)}px)`,
    };
  }
  if (type === 'left-of') {
    const ok = a.x < b.x + tol;
    return {
      pass: ok,
      actual: `x=${Math.round(a.x)}px (대상 x=${Math.round(b.x)}px)`,
      expected: `좌측 배치 (x < ${Math.round(b.x)}px)`,
    };
  }
  if (type === 'right-of') {
    const ok = a.x >= b.x + b.width - tol;
    return {
      pass: ok,
      actual: `x=${Math.round(a.x)}px (대상 우측 ${Math.round(b.x + b.width)}px)`,
      expected: `우측 배치 (x >= ${Math.round(b.x + b.width)}px)`,
    };
  }
  if (type === 'above-or-left') {
    const ok = a.y < b.y + tol || a.x < b.x + tol;
    return {
      pass: ok,
      actual: `(${Math.round(a.x)}, ${Math.round(a.y)}) vs (${Math.round(b.x)}, ${Math.round(b.y)})`,
      expected: '대상 상단 또는 좌측 배치',
    };
  }
  if (type === 'aligned-y') {
    const cyA = a.y + a.height / 2;
    const cyB = b.y + b.height / 2;
    const diff = Math.round(Math.abs(cyA - cyB) * 10) / 10;
    return {
      pass: diff <= 6,
      actual: `세로 중심선 오차 ${diff}px`,
      expected: '동일 행 세로 정렬 오차 6px 이하',
    };
  }
  return { pass: true, actual: '', expected: '' };
}

/**
 * Universal spatial integrity checks that apply to ANY business screen
 * regardless of whether a screen pattern is assigned:
 * 1. Sibling interactive control overlap (high-confidence defect)
 * 2. Same-row toolbar/button vertical misalignment (low-confidence review candidate)
 */
export function evaluateUniversalLayoutChecks(elements = []) {
  const interactiveTags = new Set(['button', 'a', 'input', 'select', 'textarea']);
  const interactiveRoles = new Set(['button', 'tab', 'link', 'menuitem']);
  const controls = elements.filter(
    el =>
      el?.rect &&
      el.rect.width >= 8 &&
      el.rect.height >= 8 &&
      (interactiveTags.has(el.tag) || interactiveRoles.has(el.role))
  );

  const byParent = new Map();
  for (const el of controls) {
    const key = el.parentId || '__root__';
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key).push(el);
  }

  const overlaps = [];
  const misalignments = [];

  for (const siblings of byParent.values()) {
    if (siblings.length < 2) continue;
    for (let i = 0; i < siblings.length; i += 1) {
      for (let j = i + 1; j < siblings.length; j += 1) {
        const a = siblings[i];
        const b = siblings[j];
        const ow = Math.min(a.rect.x + a.rect.width, b.rect.x + b.rect.width) - Math.max(a.rect.x, b.rect.x);
        const oh = Math.min(a.rect.y + a.rect.height, b.rect.y + b.rect.height) - Math.max(a.rect.y, b.rect.y);

        if (ow >= 4 && oh >= 4) {
          // Skip intentional containment where one element completely wraps the other
          const aContainsB =
            a.rect.x <= b.rect.x + 1 &&
            a.rect.y <= b.rect.y + 1 &&
            a.rect.x + a.rect.width >= b.rect.x + b.rect.width - 1 &&
            a.rect.y + a.rect.height >= b.rect.y + b.rect.height - 1;
          const bContainsA =
            b.rect.x <= a.rect.x + 1 &&
            b.rect.y <= a.rect.y + 1 &&
            b.rect.x + b.rect.width >= a.rect.x + a.rect.width - 1 &&
            b.rect.y + b.rect.height >= a.rect.y + a.rect.height - 1;
          if (!aContainsB && !bContainsA && overlaps.length < 15) {
            overlaps.push({
              selector: a.selector,
              otherSelector: b.selector,
              name: a.name || a.selector,
              otherName: b.name || b.selector,
              overlapWidth: Math.round(ow),
              overlapHeight: Math.round(oh),
              rect: a.rect,
            });
          }
          continue;
        }

        // Same horizontal row: check vertical center alignment for adjacent controls
        const hGap = Math.max(b.rect.x - (a.rect.x + a.rect.width), a.rect.x - (b.rect.x + b.rect.width));
        if (oh >= 8 && hGap >= 0 && hGap <= 80 && a.tag !== 'textarea' && b.tag !== 'textarea') {
          const cyDiff = Math.abs(
            a.rect.y + a.rect.height / 2 - (b.rect.y + b.rect.height / 2)
          );
          if (cyDiff > 6 && misalignments.length < 12) {
            misalignments.push({
              selector: a.selector,
              otherSelector: b.selector,
              name: a.name || a.selector,
              otherName: b.name || b.selector,
              offsetPx: Math.round(cyDiff * 10) / 10,
              rect: a.rect,
            });
          }
        }
      }
    }
  }

  return { overlaps, misalignments };
}

export function getPatternRuleSpec(patternId, projectOverrides = {}) {
  const meta = SCREEN_PATTERNS.find(p => p.id === patternId);
  if (!meta) return null;

  const base = DEFAULT_PATTERN_RULES[patternId] || {
    summary: `${meta.group} — ${meta.label} 화면 패턴`,
    slots: [
      { id: 'header', label: '상단/제목 영역', selector: 'header, h1, h2', required: true },
      { id: 'main', label: '핵심 콘텐츠 영역', selector: 'main, section, article', required: true },
      { id: 'actions', label: '주요 인터랙션', selector: 'button, a, input', required: true },
    ],
    layoutRules: [
      { id: 'header-above-main', label: '상단 헤더/제목은 본문 상단에 배치', type: 'above', from: 'header', to: 'main' },
    ],
  };

  const override = projectOverrides?.[patternId] || {};
  const disabledSet = new Set(override.disabledSlotIds || []);
  const disabledLayoutSet = new Set(override.disabledLayoutRuleIds || []);
  const customSelectors = override.slotSelectors || {};

  const slots = base.slots.map(slot => ({
    ...slot,
    selector: customSelectors[slot.id] || slot.selector,
    excluded: disabledSet.has(slot.id),
  }));

  for (const extra of override.customSlots || []) {
    if (extra?.id && extra?.selector) {
      slots.push({
        id: extra.id,
        label: extra.label || extra.id,
        selector: extra.selector,
        required: extra.required !== false,
        excluded: disabledSet.has(extra.id),
        custom: true,
      });
    }
  }

  const layoutRules = (base.layoutRules || []).map(rule => ({
    ...rule,
    excluded: disabledLayoutSet.has(rule.id),
  }));

  for (const extra of override.customLayoutRules || []) {
    if (extra?.id && extra?.type && extra?.fromSelector && extra?.toSelector) {
      layoutRules.push({
        ...extra,
        excluded: disabledLayoutSet.has(extra.id),
        custom: true,
      });
    }
  }

  return {
    patternId,
    label: meta.label,
    group: meta.group,
    summary: base.summary,
    projectNote: override.note || '',
    hasOverride: Boolean(
      override.note ||
        (override.disabledSlotIds && override.disabledSlotIds.length) ||
        (override.disabledLayoutRuleIds && override.disabledLayoutRuleIds.length) ||
        (override.slotSelectors && Object.keys(override.slotSelectors).length) ||
        (override.customSlots && override.customSlots.length) ||
        (override.customLayoutRules && override.customLayoutRules.length)
    ),
    slots,
    layoutRules,
  };
}

export function detectPatternCandidates(snapshot) {
  const elements = snapshot?.elements || [];
  if (!elements.length) return [];

  const count = sel => elements.filter(el => matchesSimpleSelector(el, sel)).length;
  const hasToolbar = count('[role="toolbar"]') > 0;
  const hasMain = count('main') > 0;
  const hasAside = count('aside') > 0;
  const hasTable = count('table, [role="grid"], [role="table"]') > 0;
  const hasForm = count('form') > 0;
  const hasInputs = count('input, select, textarea') > 0;
  const hasTabs = count('[role="tablist"]') > 0;
  const hasArticles = count('article, section') >= 3;

  const candidates = [];
  const push = (patternId, score, reasons) => {
    const meta = SCREEN_PATTERNS.find(p => p.id === patternId);
    if (meta && score > 0) {
      candidates.push({ patternId, label: meta.label, score, reasons });
    }
  };

  if (hasToolbar && hasMain && hasAside) {
    push('PAT-28', 92, ['상단 툴바([role="toolbar"])', '메인 캔버스(<main>)', '보조 패널(<aside>)']);
  }
  if (hasTable && hasAside) {
    push('PAT-15', 86, ['목록/테이블', '사이드바/분할 영역']);
  } else if (hasTable) {
    push('PAT-01', 82, ['테이블/그리드 구조 감지']);
  }
  if (hasForm && hasInputs) {
    push('PAT-07', 84, ['<form> 컨테이너', '입력 컨트롤 감지']);
  }
  if (hasTabs && hasInputs) {
    push('PAT-09', 80, ['탭 목록([role="tablist"])', '설정 컨트롤 감지']);
  }
  if (hasArticles && !hasTable && !hasForm) {
    push('PAT-24', 78, ['다수의 섹션/카드 영역 감지']);
  }
  if (hasAside && hasMain && !hasToolbar) {
    push('PAT-11', 74, ['사이드 목록/드로어', '메인 영역']);
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, 3);
}

export function evaluateScreenPattern(snapshot, patternId, projectOverrides = {}) {
  const elements = snapshot?.elements || [];
  const candidates = detectPatternCandidates(snapshot);
  const universal = evaluateUniversalLayoutChecks(elements);

  if (!patternId) {
    return {
      assigned: false,
      patternId: '',
      status: 'unassigned',
      candidates,
      slots: [],
      layoutChecks: [],
      universal,
      projectNote: '',
      hasOverride: false,
    };
  }

  const spec = getPatternRuleSpec(patternId, projectOverrides);
  if (!spec) {
    return {
      assigned: false,
      patternId,
      status: 'unassigned',
      candidates,
      slots: [],
      layoutChecks: [],
      universal,
      projectNote: '',
      hasOverride: false,
    };
  }

  const slotMatches = new Map();
  const evaluatedSlots = spec.slots.map(slot => {
    if (slot.excluded) {
      return { ...slot, status: 'not-applicable', matchedCount: 0, sampleSelector: '' };
    }
    const matched = elements.filter(el => matchesSimpleSelector(el, slot.selector));
    slotMatches.set(slot.id, matched);
    return {
      ...slot,
      status: matched.length > 0 ? 'pass' : slot.required ? 'review' : 'not-applicable',
      matchedCount: matched.length,
      sampleSelector: matched[0]?.selector || '',
    };
  });

  const layoutChecks = (spec.layoutRules || []).map(rule => {
    if (rule.excluded) {
      return { ...rule, status: 'not-applicable', actual: '예외 처리됨', expected: '' };
    }
    const fromEls = rule.fromSelector
      ? elements.filter(el => matchesSimpleSelector(el, rule.fromSelector))
      : slotMatches.get(rule.from) || [];
    const toEls = rule.toSelector
      ? elements.filter(el => matchesSimpleSelector(el, rule.toSelector))
      : slotMatches.get(rule.to) || [];

    if (!fromEls.length || !toEls.length) {
      return {
        ...rule,
        status: 'not-applicable',
        actual: '비교 대상 요소 미존재',
        expected: rule.label,
      };
    }

    const validFrom = fromEls.filter(el => el?.rect);
    const validTo = toEls.filter(el => el?.rect);
    const fromEl =
      rule.type === 'below'
        ? [...validFrom].sort((a, b) => b.rect.y - a.rect.y)[0]
        : validFrom[0];
    const toEl =
      rule.to === 'collection' || rule.to === 'main'
        ? [...validTo].sort((a, b) => b.rect.width * b.rect.height - a.rect.width * a.rect.height)[0]
        : validTo[0];
    if (!fromEl?.rect || !toEl?.rect) {
      return {
        ...rule,
        status: 'not-applicable',
        actual: '좌표 정보 없음',
        expected: rule.label,
      };
    }
    const rel = evaluateSpatialRelation(rule.type, fromEl.rect, toEl.rect);
    return {
      ...rule,
      status: rel.pass ? 'pass' : rule.optional ? 'review' : 'fail',
      actual: rel.actual,
      expected: rel.expected,
      selector: fromEl.selector,
      rect: fromEl.rect,
    };
  });

  const missingRequired = evaluatedSlots.filter(s => s.required && !s.excluded && s.matchedCount === 0);
  const failedLayouts = layoutChecks.filter(c => c.status === 'fail');
  const status =
    failedLayouts.length > 0 ? 'fail' : missingRequired.length > 0 ? 'review' : 'pass';

  return {
    assigned: true,
    patternId: spec.patternId,
    label: spec.label,
    group: spec.group,
    summary: spec.summary,
    projectNote: spec.projectNote,
    hasOverride: spec.hasOverride,
    status,
    candidates,
    slots: evaluatedSlots,
    layoutChecks,
    universal,
  };
}
