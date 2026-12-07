function parsePx(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.endsWith('rem')) {
    const rem = parseFloat(trimmed);
    return Number.isFinite(rem) ? Math.round(rem * 16 * 10) / 10 : null;
  }
  if (!trimmed.endsWith('px')) return null;
  const num = parseFloat(trimmed);
  return Number.isFinite(num) ? num : null;
}

export function rgbToHex(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed === 'transparent') return null;
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [, a, b, c] = trimmed.toUpperCase();
    return `#${a}${a}${b}${b}${c}${c}`;
  }
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  const match = trimmed.match(
    /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/i
  );
  if (!match) return null;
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
 * Builds the project's Ground Truth Allowed Token Set from:
 * - Page `:root` CSS custom properties (`snapshot.cssVariables`)
 * - Registered design library CSS tokens (`project.libraries[].tokens`)
 */
export function buildAllowedTokenBaseline({ cssVariables = [], libraries = [] } = {}) {
  const spacingTokens = new Map(); // px -> tokenName
  const fontSizeTokens = new Map(); // px -> tokenName
  const colorTokens = new Map(); // #RRGGBB -> tokenName

  const allVars = [
    ...cssVariables,
    ...libraries.flatMap(lib => (lib.tokens || []).map(t => ({ name: t.name, value: t.value }))),
  ];

  for (const item of allVars) {
    if (!item?.name || !item?.value) continue;
    const name = String(item.name).trim();
    const val = String(item.value).trim();

    const hex = rgbToHex(val);
    if (hex) {
      const baseHex = hex.split(' ')[0];
      if (!colorTokens.has(baseHex)) colorTokens.set(baseHex, name);
      continue;
    }

    const px = parsePx(val);
    if (px !== null && px > 0) {
      if (/font|text|size|heading|title|body|caption/i.test(name)) {
        if (!fontSizeTokens.has(px)) fontSizeTokens.set(px, name);
      } else if (/space|gap|pad|margin|inset|gutter|size|radius/i.test(name)) {
        if (!spacingTokens.has(px)) spacingTokens.set(px, name);
      } else {
        if (!spacingTokens.has(px)) spacingTokens.set(px, name);
      }
    }
  }

  return {
    totalTokens: allVars.length,
    spacingTokens,
    fontSizeTokens,
    colorTokens,
  };
}

function findNearestToken(px, tokenMap, fallbackUnit) {
  if (tokenMap.size > 0) {
    let bestPx = null;
    let bestName = null;
    let bestDiff = Infinity;
    for (const [val, name] of tokenMap.entries()) {
      const diff = Math.abs(px - val);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestPx = val;
        bestName = name;
      }
    }
    if (bestPx !== null) return { px: bestPx, name: bestName };
  }
  return { px: Math.max(fallbackUnit, Math.round(px / fallbackUnit) * fallbackUnit), name: '' };
}

/**
 * Automatically audits real measured DOM elements against the project's Ground Truth:
 * 1. Spacing check (passes values declared in :root/library tokens or grid; flags hardcoded deviations)
 * 2. Typography scale inventory & readability warnings (aware of declared font-size tokens)
 * 3. Live color palette (distinguishes declared DS token colors vs hardcoded colors)
 * 4. Respects project allowlist (waived/false-positive exceptions)
 */
export function analyzeRedlineSpec(
  elements = [],
  gridOrOptions = 4
) {
  const opts =
    typeof gridOrOptions === 'number'
      ? { gridUnit: gridOrOptions }
      : gridOrOptions || {};
  const unit = opts.gridUnit === 8 ? 8 : 4;
  const allowlist = Array.isArray(opts.allowlist) ? opts.allowlist : [];
  const waivedKeys = new Set(
    allowlist
      .filter(entry => entry?.ruleId)
      .map(entry => `${entry.ruleId}::${entry.selector || '*'}`)
  );
  const isWaived = (ruleId, selector = '*') =>
    waivedKeys.has(`${ruleId}::${selector}`) || waivedKeys.has(`${ruleId}::*`);

  const baseline = buildAllowedTokenBaseline({
    cssVariables: opts.cssVariables || [],
    libraries: opts.libraries || [],
  });

  const spacingMap = new Map();
  const typeMap = new Map();
  const colorMap = new Map();
  let offGridTotal = 0;
  let waivedSpacingCount = 0;

  for (const el of elements) {
    if (!el?.rect || !el.styles) continue;
    const s = el.styles;

    // 1. Spacing check against project tokens first, then 4px/8px grid
    for (const prop of SPACING_PROPS) {
      const px = parsePx(s[prop]);
      if (px === null || px < 3) continue;

      // Ground truth check: if value matches a declared project spacing token (±0.5px), it is valid!
      let matchedToken = '';
      for (const [tokenPx, tokenName] of baseline.spacingTokens.entries()) {
        if (Math.abs(px - tokenPx) <= 0.5) {
          matchedToken = tokenName;
          break;
        }
      }
      if (matchedToken) continue;

      const nearest = findNearestToken(px, baseline.spacingTokens, unit);
      const gridNearest = Math.max(unit, Math.round(px / unit) * unit);
      const gridDelta = Math.round((px - gridNearest) * 10) / 10;
      if (Math.abs(gridDelta) > 0.5) {
        const rounded = `${Math.round(px * 10) / 10}px`;
        const ruleId = `redline-spacing:${prop}:${rounded}`;
        if (isWaived(ruleId)) {
          waivedSpacingCount += 1;
          continue;
        }
        offGridTotal += 1;
        const key = `${prop}:${rounded}`;
        if (!spacingMap.has(key)) {
          spacingMap.set(key, {
            id: ruleId,
            ruleId,
            property: prop,
            actual: rounded,
            actualPx: px,
            nearestPx: nearest.px,
            nearestToken: nearest.name,
            deltaPx: Math.round((px - nearest.px) * 10) / 10,
            confidence: baseline.spacingTokens.size > 0 ? 'medium' : 'low',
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
      const lhLabel =
        lhPx !== null ? `${Math.round(lhPx * 10) / 10}px` : s['line-height'] || 'normal';
      const key = `${sizeLabel}/${lhLabel}/${weight}`;

      let matchedToken = '';
      for (const [tokenPx, tokenName] of baseline.fontSizeTokens.entries()) {
        if (Math.abs(fontSizePx - tokenPx) <= 0.5) {
          matchedToken = tokenName;
          break;
        }
      }

      if (!typeMap.has(key)) {
        let warning = '';
        if (fontSizePx < 12 && !matchedToken) warning = '12px 미만 비표준 극소 텍스트';
        else if (lhRatio !== null && lhRatio < 1.2) warning = `행간 과밀 (${lhRatio}x)`;
        else if (Math.abs(fontSizePx - Math.round(fontSizePx)) > 0.1 && !matchedToken) {
          warning = '소수점 폰트 크기';
        }
        typeMap.set(key, {
          id: `redline-type:${key}`,
          fontSize: sizeLabel,
          fontSizePx,
          lineHeight: lhLabel,
          lineHeightRatio: lhRatio,
          fontWeight: weight,
          fontFamily: (s['font-family'] || '').split(',')[0]?.replace(/['"]/g, '').trim() || '',
          matchedToken,
          warning,
          elementIds: [],
        });
      }
      const entry = typeMap.get(key);
      if (!entry.elementIds.includes(el.id)) entry.elementIds.push(el.id);
    }

    // 3. Color palette (text & background) matched against project color tokens
    for (const [prop, kind] of [
      ['color', 'text'],
      ['background-color', 'bg'],
    ]) {
      const hex = rgbToHex(s[prop]);
      if (!hex) continue;
      const baseHex = hex.split(' ')[0];
      const matchedToken = baseline.colorTokens.get(baseHex) || '';
      const key = `${kind}:${hex}`;
      if (!colorMap.has(key)) {
        colorMap.set(key, {
          id: `redline-color:${key}`,
          ruleId: `redline-color:${key}`,
          hex,
          raw: s[prop],
          kind,
          matchedToken,
          waived: isWaived(`redline-color:${key}`),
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
    .sort((a, b) => {
      // Surface hardcoded non-token colors first when project color tokens exist
      if (baseline.colorTokens.size > 0 && Boolean(a.matchedToken) !== Boolean(b.matchedToken)) {
        return a.matchedToken ? 1 : -1;
      }
      return b.elementIds.length - a.elementIds.length;
    })
    .slice(0, 28);

  const nonTokenColorCount =
    baseline.colorTokens.size > 0
      ? colors.filter(c => !c.matchedToken && !c.waived).length
      : 0;

  return {
    gridUnit: unit,
    baselineTokenCount: baseline.totalTokens,
    spacingIssues,
    typography,
    colors,
    summary: {
      offGridCount: offGridTotal,
      offGridGroups: spacingIssues.length,
      waivedSpacingCount,
      typeScaleCount: typography.length,
      typeWarnings: typography.filter(t => t.warning).length,
      colorCount: colors.length,
      nonTokenColorCount,
      elementCount: elements.length,
    },
  };
}
