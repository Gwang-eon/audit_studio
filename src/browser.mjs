import { createRequire } from 'node:module';
import { inspectDom } from './inspect-dom.mjs';
import { sameOriginUrl } from './project.mjs';

const require = createRequire(import.meta.url);

export async function inspectAccessibility() {
  const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21aa','wcag22aa'] } });
  return {
    violations: result.violations.map(item => ({ id: item.id, help: item.help, description: item.description, impact: item.impact, helpUrl: item.helpUrl, nodes: item.nodes.slice(0, 100).map(node => {
      let rect = null;
      try {
        const el = document.querySelector(node.target.join(' '));
        if (el) { const r = el.getBoundingClientRect(); rect = { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; }
      } catch {}
      return { target: node.target, failureSummary: node.failureSummary, rect };
    }) })),
    passes: result.passes.map(({ id, help }) => ({ id, help })),
    incomplete: result.incomplete.map(({ id, help }) => ({ id, help }))
  };
}

const dangerous = /logout|log-out|signout|sign-out|delete|destroy|remove|terminate|unsubscribe|삭제|탈퇴|로그아웃|결제|구매|저장|해지/i;
export function canDiscover(url) {
  return !dangerous.test(new URL(url).pathname);
}

export class BrowserAdapter {
  constructor() { this.sessions = new Map(); }

  async session(project, headed = false) {
    const existing = this.sessions.get(project.id);
    if (existing && !existing.page.isClosed() && (!headed || existing.headed)) return existing;
    if (existing) await existing.browser.close();
    let chromium;
    try { ({ chromium } = await import('playwright')); }
    catch { throw new Error('Playwright는 선택 기능입니다. npm install playwright 후 npm run browser:install을 실행하거나 브라우저 확장으로 수집하세요.'); }
    let browser;
    try { browser = await chromium.launch({ headless: !headed }); }
    catch { throw new Error('측정용 브라우저를 실행하지 못했습니다. npm run browser:install로 설치하고 일반 터미널에서 실행하거나 브라우저 확장을 사용하세요.'); }
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    await context.route('**/*', async route => {
      const request = route.request();
      if (request.isNavigationRequest() && request.frame() === session.page?.mainFrame() && new URL(request.url()).origin !== new URL(project.baseUrl).origin) return route.abort('blockedbyclient');
      return route.continue();
    });
    const page = await context.newPage();
    const session = { browser, context, page, headed };
    page.on('dialog', dialog => dialog.dismiss());
    this.sessions.set(project.id, session);
    return session;
  }

  async navigate(project, url, viewport, steps = []) {
    const { page } = await this.session(project);
    await page.setViewportSize(viewport);
    const response = await page.goto(sameOriginUrl(url, project.baseUrl), { waitUntil: 'domcontentloaded', timeout: 20000 });
    sameOriginUrl(page.url(), project.baseUrl);
    if (response && response.status() >= 400) throw new Error(`대상 서버가 HTTP ${response.status()}를 반환했습니다.`);
    await page.evaluate(() => Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 2000))]));
    for (const step of steps) {
      const element = page.locator(step.selector);
      const safe = await element.evaluate(el => {
        const label = (el.textContent || '') + (el.getAttribute('aria-label') || '');
        const danger = /logout|signout|delete|remove|terminate|submit|삭제|탈퇴|로그아웃|결제|구매|저장|해지/i;
        return !danger.test(label) && !el.matches('button[type="submit"],input,a') && (el.matches('[role="tab"],button[aria-expanded]') || Boolean(el.closest('nav,[role="navigation"],aside')));
      });
      if (!safe) throw new Error('이 동작은 자동 탐색 대상이 아닙니다. 브라우저에서 직접 조작한 뒤 확장으로 수집하세요.');
      await element.click();
      await page.waitForTimeout(200);
      sameOriginUrl(page.url(), project.baseUrl);
    }
    await page.waitForTimeout(250);
    return page;
  }

  async capture(project, screen, viewport, preview) {
    const page = await this.navigate(project, screen.url, viewport, screen.steps);
    // Prevent infinite Droste mirror nesting when Audit Studio captures itself.
    await page.evaluate(() => {
      const shell = document.querySelector('.audit-shell');
      if (!shell) return;
      for (const frame of shell.querySelectorAll('.capture-frame')) {
        frame.innerHTML =
          '<div style="display:grid;place-items:center;min-height:360px;padding:32px;background:#10131a;color:#93a1b7;font-size:13px;text-align:center;">자기 자신(Audit Studio) 캡처 시 무한 중첩 방지를 위해 내부 미리보기 이미지를 생략했습니다.</div>';
      }
    });
    if (preview) {
      // Only styles generated from registered token rules are accepted by the server.
      await page.addStyleTag({ content: `${preview.selector} { ${preview.property}: ${preview.value} !important; }` });
    }
    const snapshot = await page.evaluate(inspectDom, { tokenRules: project.tokens });
    let axe;
    try {
      await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
      axe = await page.evaluate(inspectAccessibility);
    } catch (error) { axe = { error: error.message }; }
    const height = Math.min(12000, snapshot.document.height);
    const width = Math.min(4000, snapshot.document.width);
    // Without fullPage, Playwright clips a document-sized rect to the viewport.
    // Keep the requested layout viewport while capturing the bounded document.
    const screenshot = await page.screenshot({ type: 'png', fullPage: true, clip: { x: 0, y: 0, width, height }, animations: 'disabled', timeout: 20000 });
    return { snapshot, axe, screenshot, screenshotBounds: { x: 0, y: 0, width, height }, captureTruncated: snapshot.document.height > height || snapshot.document.width > width };
  }

  async discover(project, { maxPages = 12, depth = 2 }, progress) {
    const queue = [{ url: project.baseUrl, depth: 0 }];
    const visited = new Set();
    const screens = [];
    const errors = [];
    while (queue.length && visited.size < maxPages) {
      const current = queue.shift();
      if (visited.has(current.url) || !canDiscover(current.url)) continue;
      visited.add(current.url);
      progress(`화면 탐색 ${visited.size}/${maxPages}: ${new URL(current.url).pathname}`);
      try {
        const page = await this.navigate(project, current.url, { width: 1440, height: 1000 });
        const snapshot = await page.evaluate(inspectDom, {});
        screens.push({ url: snapshot.url, name: snapshot.title || new URL(snapshot.url).pathname, links: snapshot.links, actions: snapshot.actions });
        if (current.depth < depth) {
          for (const link of snapshot.links.filter(item => item.group === 'navigation')) {
            const url = sameOriginUrl(link.url, project.baseUrl);
            if (queue.length < 100 && !visited.has(url) && canDiscover(url)) queue.push({ url, depth: current.depth + 1 });
          }
        }
      } catch (error) { errors.push({ url: current.url, error: error.message }); }
    }
    if (!screens.length && errors.length) throw new Error(errors[0].error);
    return { screens, errors, limited: queue.length > 0 };
  }

  async login(project) {
    const { page } = await this.session(project, true);
    await page.goto(project.baseUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
    return { message: '열린 브라우저에서 로그인하세요. 이 서버 실행 중의 측정 세션에만 유지됩니다.' };
  }

  async close() {
    await Promise.allSettled([...this.sessions.values()].map(session => session.browser.close()));
    this.sessions.clear();
  }
}
