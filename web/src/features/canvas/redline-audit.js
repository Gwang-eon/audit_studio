function parsePx(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed.endsWith('px')) return null;
  const num = parseFloat(trimmed);
  return Number.isFinite(num) ? num : null;
}

export function rgbToHex(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed === 'transparent') return null;
  const match = trimmed.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (!match) return trimmed.startsWith('#') ? trimmed.toUpperCase() : null;
  const alpha = match[4] !== undefined ? parseFloat(match[4]) : 1;
  if (alpha === 0) return null;
  const hex = [match[1], match[2], match[3]]
    .map(n => Math.min(255, Math.max(0, Number(n))).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return alpha < 1 ? `#${hex} (${Math.round(alpha * 100)}%)` : `#${hex}`;
}

const SPACING_PROPS = [
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'gap',
  'row-gap',
  'column-gap',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
];

export const REGISTERABLE_TOKEN_PROPS = new Set([
  'gap',
  'row-gap',
  'column-gap',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'width',
  'height',
  'min-height',
  'font-size',
  'line-height',
  'border-radius',
  'color',
  'background-color',
]);

/**
 * Automatically audits real measured DOM elements for Redline QA:
 * 1. Spacing grid adherence (4px / 8px scale)
 * 2. Typography scale inventory & readability warnings
 * 3. Live color palette (text & surface swatches)
 */
export function analyzeRedlineSpec(elements = [], gridUnit = 4) {
  const unit = gridUnit === 8 ? 8 : 4;
  const spacingMap = new Map();
  const typeMap = new Map();
  const colorMap = new Map();
  let offGridTotal = 0;

  for (const el of elements) {
    if (!el?.rect || !el.styles) continue;
    const s = el.styles;

    // 1. Spacing grid check (flag values >= 3px that are off the 4px/8px grid by > 0.5px)
    for (const prop of SPACING_PROPS) {
      const px = parsePx(s[prop]);
      if (px === null || px < 3) continue;
      const nearest = Math.max(unit, Math.round(px / unit) * unit);
      const delta = Math.round((px - nearest) * 10) / 10;
      if (Math.abs(delta) > 0.5) {
        offGridTotal += 1;
        const rounded = `${Math.round(px * 10) / 10}px`;
        const key = `${prop}:${rounded}`;
        if (!spacingMap.has(key)) {
          spacingMap.set(key, {
            id: `grid:${key}`,
            property: prop,
            actual: rounded,
            actualPx: px,
            nearestPx: nearest,
            deltaPx: delta,
            elementIds: [],
            sampleSelector: el.selector,
          });
        }
        const entry = spacingMap.get(key);
        if (!entry.elementIds.includes(el.id)) entry.elementIds.push(el.id);
      }
    }

    // 2. Typography scale inventory
    const fontSizePx = parsePx(s['font-size']);
    if (fontSizePx !== null && fontSizePx > 0 && el.name) {
      const lhPx = parsePx(s['line-height']);
      const lhRatio = lhPx !== null ? Math.round((lhPx / fontSizePx) * 100) / 100 : null;
      const weight = (s['font-weight'] || '400').trim();
      const sizeLabel = `${Math.round(fontSizePx * 10) / 10}px`;
      const lhLabel = lhPx !== null ? `${Math.round(lhPx * 10) / 10}px` : s['line-height'] || 'normal';
      const key = `${sizeLabel}/${lhLabel}/${weight}`;
      if (!typeMap.has(key)) {
        let warning = '';
        if (fontSizePx < 12) warning = '12px 미만 극소 텍스트';
        else if (lhRatio !== null && lhRatio < 1.2) warning = `행간 과밀 (${lhRatio}x)`;
        else if (Math.abs(fontSizePx - Math.round(fontSizePx)) > 0.1) warning = '소수점 폰트 크기';
        typeMap.set(key, {
          id: `type:${key}`,
          fontSize: sizeLabel,
          fontSizePx,
          lineHeight: lhLabel,
          lineHeightRatio: lhRatio,
          fontWeight: weight,
          fontFamily: (s['font-family'] || '').split(',')[0]?.replace(/['"]/g, '').trim() || '',
          warning,
          elementIds: [],
        });
      }
      const entry = typeMap.get(key);
      if (!entry.elementIds.includes(el.id)) entry.elementIds.push(el.id);
    }

    // 3. Color palette (text & background)
    for (const [prop, kind] of [
      ['color', 'text'],
      ['background-color', 'bg'],
    ]) {
      const hex = rgbToHex(s[prop]);
      if (!hex) continue;
      const key = `${kind}:${hex}`;
      if (!colorMap.has(key)) {
        colorMap.set(key, {
          id: `color:${key}`,
          hex,
          raw: s[prop],
          kind,
          elementIds: [],
        });
      }
      const entry = colorMap.get(key);
      if (!entry.elementIds.includes(el.id)) entry.elementIds.push(el.id);
    }
  }

  const spacingIssues = [...spacingMap.values()]
    .sort((a, b) => b.elementIds.length - a.elementIds.length)
    .slice(0, 30);

  const typography = [...typeMap.values()].sort((a, b) => b.fontSizePx - a.fontSizePx);

  const colors = [...colorMap.values()]
    .sort((a, b) => b.elementIds.length - a.elementIds.length)
    .slice(0, 24);

  const typeWarnings = typography.filter(t => t.warning).length;

  return {
    gridUnit: unit,
    spacingIssues,
    typography,
    colors,
    summary: {
      offGridCount: offGridTotal,
      offGridGroups: spacingIssues.length,
      typeScaleCount: typography.length,
      typeWarnings,
      colorCount: colors.length,
      elementCount: elements.length,
    },
  };
}
