// Runs inside the inspected browser page. Keep this function self-contained.
export function inspectDom({ tokenRules = [], maxElements = 1200 } = {}) {
  const visible = element => {
    const r = element.getBoundingClientRect();
    const s = getComputedStyle(element);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const selector = element => {
    if (element.id && document.querySelectorAll(`#${CSS.escape(element.id)}`).length === 1) return `#${CSS.escape(element.id)}`;
    const parts = [];
    for (let el = element; el && el !== document.documentElement; el = el.parentElement) {
      if (el.id && document.querySelectorAll(`#${CSS.escape(el.id)}`).length === 1) {
        parts.unshift(`#${CSS.escape(el.id)}`);
        break;
      }
      const tag = el.localName;
      if (!tag) break;
      const siblings = [...(el.parentElement?.children || [])].filter(sibling => sibling.localName === tag);
      parts.unshift(`${tag}${siblings.length > 1 ? `:nth-of-type(${siblings.indexOf(el) + 1})` : ''}`);
    }
    return parts.join(' > ');
  };
  const rect = element => {
    const r = element.getBoundingClientRect();
    return { x: Math.round((r.left + scrollX) * 100) / 100, y: Math.round((r.top + scrollY) * 100) / 100, width: Math.round(r.width * 100) / 100, height: Math.round(r.height * 100) / 100 };
  };
  const text = element => (element.getAttribute('aria-label') || element.labels?.[0]?.innerText || element.getAttribute('alt') || element.innerText || element.textContent || element.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 120);
  const queryAllDeep = (root, cssSelector, seen = new Set(), out = []) => {
    for (const el of root.querySelectorAll(cssSelector)) {
      if (!seen.has(el)) {
        seen.add(el);
        out.push(el);
      }
    }
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) queryAllDeep(el.shadowRoot, cssSelector, seen, out);
    }
    return out;
  };
  const inferComponentHint = element => {
    const explicit =
      element.getAttribute('data-ds-component') ||
      element.getAttribute('data-component') ||
      element.getAttribute('data-slot') ||
      '';
    if (explicit) return { component: explicit, evidence: 'dom-annotation' };
    const cls = typeof element.className === 'string' ? element.className : '';
    const hint =
      cls.match(/\b(lu-[a-z][a-z0-9-]*|Mui[A-Z][A-Za-z0-9]*|ant-[a-z][a-z0-9-]*|chakra-[a-z][a-z0-9-]*)\b/)?.[1] ||
      '';
    return hint
      ? { component: hint, evidence: 'class-hint' }
      : { component: '', evidence: 'unmapped' };
  };
  const query =
    'header,nav,main,aside,footer,section,article,form,table,thead,tbody,tr,th,td,ul,ol,li,dl,dt,dd,fieldset,h1,h2,h3,h4,h5,h6,p,button,a,input,select,textarea,label,img,pre,code,[role],[data-component],[data-ds-component],[data-slot]';
  const baseNodes = queryAllDeep(document, query).filter(visible);
  const nodeSet = new Set(baseNodes);

  // Include meaningful layout/card/text containers (div/span) so real React/admin UIs
  // can be inspected accurately in Redline mode without flooding with empty wrappers.
  const pxVal = v => {
    const n = parseFloat(v);
    return Number.isFinite(n) && String(v).trim().endsWith('px') ? n : 0;
  };
  const extraNodes = [];
  for (const el of queryAllDeep(document, 'div,span')) {
    if (nodeSet.has(el) || !visible(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 12 || r.height < 12) continue;
    const s = getComputedStyle(el);
    const hasBoxStyle =
      pxVal(s.paddingTop) > 0 ||
      pxVal(s.paddingRight) > 0 ||
      pxVal(s.paddingBottom) > 0 ||
      pxVal(s.paddingLeft) > 0 ||
      pxVal(s.gap) > 0 ||
      pxVal(s.borderTopWidth) > 0 ||
      pxVal(s.borderRadius) > 0 ||
      (s.backgroundColor && s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent');
    const isLayout = s.display.includes('flex') || s.display.includes('grid');
    const hasDirectText = [...el.childNodes].some(
      n => n.nodeType === 3 && n.textContent && n.textContent.trim().length > 0
    );
    if (!hasBoxStyle && !isLayout && !hasDirectText) continue;
    // Skip redundant single-child wrappers with identical rect.
    if (!hasDirectText && el.children.length === 1) {
      const cr = el.children[0].getBoundingClientRect();
      if (
        Math.abs(cr.left - r.left) < 1 &&
        Math.abs(cr.top - r.top) < 1 &&
        Math.abs(cr.width - r.width) < 1 &&
        Math.abs(cr.height - r.height) < 1
      ) {
        continue;
      }
    }
    nodeSet.add(el);
    extraNodes.push(el);
    if (baseNodes.length + extraNodes.length >= maxElements) break;
  }

  const nodes = [...baseNodes, ...extraNodes];
  const selected = nodes.slice(0, maxElements);
  const nodeIds = new Map(selected.map((element, index) => [element, `el-${index + 1}`]));
  const styleKeys = [
    'display',
    'position',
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
    'border-top-width',
    'border-right-width',
    'border-bottom-width',
    'border-left-width',
    'border-color',
    'border-radius',
    'font-size',
    'font-weight',
    'line-height',
    'font-family',
    'color',
    'background-color',
    'width',
    'height',
    'overflow-x',
    'overflow-y',
    'text-overflow',
    'white-space',
  ];
  const elements = selected.map(element => {
    const style = getComputedStyle(element);
    let parent = element.parentElement || element.getRootNode?.()?.host || null;
    while (parent && !nodeIds.has(parent)) parent = parent.parentElement || parent.getRootNode?.()?.host || null;
    const mapped = inferComponentHint(element);
    const r = rect(element);
    const textTruncated =
      element.scrollWidth > element.clientWidth + 2 &&
      ['hidden', 'clip'].includes(style.overflowX) &&
      style.textOverflow !== 'ellipsis';
    return {
      id: nodeIds.get(element), parentId: nodeIds.get(parent) || null,
      instanceKey: element.getAttribute('data-audit-key') || null,
      tag: element.localName, role: element.getAttribute('role') || '', name: text(element), selector: selector(element), rect: r,
      component: mapped.component, componentEvidence: mapped.evidence,
      ...(textTruncated ? { textTruncated: true } : {}),
      styles: Object.fromEntries(styleKeys.map(key => [key, style.getPropertyValue(key)]))
    };
  });
  const links = [...document.querySelectorAll('a[href]')].filter(visible).flatMap(element => {
    try {
      const url = new URL(element.getAttribute('href'), location.href);
      if (url.origin !== location.origin || !['http:','https:'].includes(url.protocol) || element.hasAttribute('download')) return [];
      return [{ url: url.href, name: text(element) || url.pathname, selector: selector(element), group: element.closest('nav,[role="navigation"],aside') ? 'navigation' : 'content' }];
    } catch { return []; }
  });
  const actions = [...document.querySelectorAll('[role="tab"],nav button,[role="navigation"] button,aside button,button[aria-expanded]')].filter(visible).map(element => ({
    name: text(element), selector: selector(element), role: element.getAttribute('role') || 'button', expanded: element.getAttribute('aria-expanded'), selected: element.getAttribute('aria-selected')
  }));
  const tokens = tokenRules.map(rule => {
    try {
      const found = [...document.querySelectorAll(rule.selector)].filter(visible);
      if (!found.length) return { ...rule, status: 'not-tested', reason: '선택자에 해당하는 가시 요소가 없습니다.', matches: [] };
      const matches = found.slice(0, 100).map(element => {
        const rawActual = getComputedStyle(element).getPropertyValue(rule.property).trim();
        const box = rect(element);
        const px = /^-?\d*\.?\d+px$/;
        const isMinBound = rule.property === 'min-height' || rule.property === 'min-width';
        const isMaxBound = rule.property === 'max-height' || rule.property === 'max-width';
        let actual = rawActual;
        if ((isMinBound || isMaxBound) && (!px.test(rawActual) || parseFloat(rawActual) === 0)) {
          const rendered = rule.property.endsWith('height') ? box.height : box.width;
          if (rendered > 0) actual = `${rendered}px`;
        }
        let pass;
        if (px.test(actual) && px.test(rule.expected)) {
          const a = parseFloat(actual);
          const e = parseFloat(rule.expected);
          pass = isMinBound ? a >= e - rule.tolerance : isMaxBound ? a <= e + rule.tolerance : Math.abs(a - e) <= rule.tolerance;
        } else {
          pass = actual === rule.expected.trim();
        }
        return { selector: selector(element), actual, pass, rect: box };
      });
      return { ...rule, status: matches.some(item => !item.pass) ? 'fail' : found.length > 100 ? 'review' : 'pass', matches, truncated: found.length > 100 };
    } catch (error) { return { ...rule, status: 'not-tested', reason: error.message, matches: [] }; }
  });
  const smallTargets = selected.filter(element => {
    if (!element.matches('button,a,input:not([type="hidden"]),select,textarea,[role="button"]') || element.matches(':disabled')) return false;
    const s = getComputedStyle(element);
    if (s.pointerEvents === 'none' || Number(s.opacity) === 0 || element.getAttribute('aria-hidden') === 'true') return false;
    const r = element.getBoundingClientRect();
    // Skip visually hidden (sr-only / 1x1 native select wrappers).
    if (r.width <= 2 || r.height <= 2) return false;
    // Skip column/pane resize handles (not standard click targets).
    const label = text(element);
    if (
      element.getAttribute('role') === 'separator' ||
      /resize/i.test(s.cursor || '') ||
      ((r.width <= 12 || r.height <= 12) && /열\s*너비|resize|크기\s*조절|분할/i.test(label))
    ) {
      return false;
    }
    // For form inputs nested inside a styled visual control wrapper (e.g. search box), use the wrapper's hit area.
    if (element.matches('input,textarea,select') && element.parentElement) {
      const p = element.parentElement;
      const ps = getComputedStyle(p);
      const pr = p.getBoundingClientRect();
      const hasVisualFrame =
        parseFloat(ps.borderTopWidth) > 0 ||
        parseFloat(ps.borderBottomWidth) > 0 ||
        (ps.backgroundColor && ps.backgroundColor !== 'rgba(0, 0, 0, 0)' && ps.backgroundColor !== 'transparent');
      if (hasVisualFrame && pr.width >= 24 && pr.height >= 24 && pr.height <= 80) {
        return false;
      }
    }
    return r.width < 24 || r.height < 24;
  }).map(element => ({ selector: selector(element), name: text(element), rect: rect(element) })).slice(0, 100);
  // Extract declared :root CSS custom properties so Redline QA compares against real project tokens.
  const cssVariables = [];
  const seenVars = new Set();
  const rootStyle = getComputedStyle(document.documentElement);
  const recordVar = name => {
    if (!name || !name.startsWith('--') || seenVars.has(name) || cssVariables.length >= 300) return;
    const value = rootStyle.getPropertyValue(name).trim();
    if (!value) return;
    seenVars.add(name);
    cssVariables.push({ name, value });
  };
  for (let i = 0; i < rootStyle.length; i += 1) {
    const prop = rootStyle[i];
    if (prop && prop.startsWith('--')) recordVar(prop);
  }
  for (const sheet of [...document.styleSheets]) {
    let rules;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    if (!rules) continue;
    for (const rule of [...rules]) {
      if (rule.type === 1 && rule.selectorText && /:root|html|\[data-theme/.test(rule.selectorText)) {
        for (let i = 0; i < rule.style.length; i += 1) {
          const prop = rule.style[i];
          if (prop && prop.startsWith('--')) recordVar(prop);
        }
      }
    }
  }

  return {
    url: location.href, title: document.title,
    document: { width: Math.max(document.documentElement.scrollWidth, innerWidth), height: Math.max(document.documentElement.scrollHeight, innerHeight), viewportWidth: innerWidth, viewportHeight: innerHeight, scrollX, scrollY, devicePixelRatio },
    elements, links, actions, tokens, smallTargets, cssVariables, truncated: nodes.length > maxElements,
    coverage: { iframes: document.querySelectorAll('iframe').length, shadowHosts: [...document.querySelectorAll('*')].filter(el => el.shadowRoot).length }
  };
}
