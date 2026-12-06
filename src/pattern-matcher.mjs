import { SCREEN_PATTERNS } from './templates.mjs';

export const DEFAULT_PATTERN_RULES = {
  'PAT-01': {
    summary: '검색·필터 툴바와 목록/테이블, 행 단위 액션이 분리된 기본 목록 화면',
    slots: [
      { id: 'heading', label: '화면 제목', selector: 'h1, h2', required: true },
      { id: 'search', label: '검색·필터 입력', selector: 'input[type="search"], input[type="text"], [role="search"]', required: false },
      { id: 'collection', label: '목록 또는 테이블', selector: 'table, [role="grid"], [role="table"], [role="list"]', required: true },
      { id: 'actions', label: '상단/행 액션 버튼', selector: 'button, [role="button"]', required: true },
    ],
  },
  'PAT-02': {
    summary: '카드·갤러리 그리드 기반 목록 화면',
    slots: [
      { id: 'heading', label: '화면 제목', selector: 'h1, h2', required: true },
      { id: 'cards', label: '카드/아티클 영역', selector: 'article, [data-ds-component*="Card"], section', required: true },
      { id: 'actions', label: '카드/상단 액션', selector: 'button, a', required: true },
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
  },
  'PAT-09': {
    summary: '탭 또는 카테고리 네비게이션으로 구분된 설정 화면',
    slots: [
      { id: 'tabs', label: '탭/카테고리 네비게이션', selector: '[role="tablist"], nav', required: true },
      { id: 'controls', label: '설정 입력 컨트롤', selector: 'input, select, textarea, button', required: true },
    ],
  },
  'PAT-11': {
    summary: '목록에서 항목을 선택하면 우측 드로어/패널로 상세를 여는 화면',
    slots: [
      { id: 'collection', label: '마스터 목록', selector: 'table, [role="list"], nav, aside', required: true },
      { id: 'detail', label: '상세 드로어/패널', selector: '[role="dialog"], aside, section', required: true },
    ],
  },
  'PAT-15': {
    summary: '마스터 목록 + 상세 + 하위 목록(1:N:M) 복합 분할 화면',
    slots: [
      { id: 'nav', label: '마스터 목록/네비게이션', selector: 'aside, nav', required: true },
      { id: 'main', label: '상세 본문', selector: 'main, section', required: true },
      { id: 'sublist', label: '하위 테이블/목록', selector: 'table, [role="grid"], [role="list"]', required: false },
    ],
  },
  'PAT-24': {
    summary: 'KPI 요약 지표와 현황 카드·목록이 배치된 대시보드 화면',
    slots: [
      { id: 'heading', label: '대시보드 제목', selector: 'h1, h2', required: true },
      { id: 'cards', label: 'KPI / 요약 카드', selector: 'article, section, [data-ds-component*="Card"]', required: true },
      { id: 'nav', label: '글로벌/사이드 네비게이션', selector: 'header, nav, aside', required: true },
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
  };

  const override = projectOverrides?.[patternId] || {};
  const disabledSet = new Set(override.disabledSlotIds || []);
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

  return {
    patternId,
    label: meta.label,
    group: meta.group,
    summary: base.summary,
    projectNote: override.note || '',
    hasOverride: Boolean(
      override.note ||
        (override.disabledSlotIds && override.disabledSlotIds.length) ||
        (override.slotSelectors && Object.keys(override.slotSelectors).length) ||
        (override.customSlots && override.customSlots.length)
    ),
    slots,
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
  const candidates = detectPatternCandidates(snapshot);
  if (!patternId) {
    return {
      assigned: false,
      patternId: '',
      status: 'unassigned',
      candidates,
      slots: [],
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
      projectNote: '',
      hasOverride: false,
    };
  }

  const elements = snapshot?.elements || [];
  const evaluatedSlots = spec.slots.map(slot => {
    if (slot.excluded) {
      return { ...slot, status: 'not-applicable', matchedCount: 0, sampleSelector: '' };
    }
    const matched = elements.filter(el => matchesSimpleSelector(el, slot.selector));
    return {
      ...slot,
      status: matched.length > 0 ? 'pass' : slot.required ? 'review' : 'not-applicable',
      matchedCount: matched.length,
      sampleSelector: matched[0]?.selector || '',
    };
  });

  const missingRequired = evaluatedSlots.filter(s => s.required && !s.excluded && s.matchedCount === 0);
  const status = missingRequired.length > 0 ? 'review' : 'pass';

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
  };
}
