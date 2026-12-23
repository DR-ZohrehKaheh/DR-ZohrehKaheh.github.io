// Read-only rendering of the checked-out candidate; never deploys the site.
import { createServer } from 'node:http';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { resolve, relative, join, extname, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';

const root = resolve(process.argv[2] || '.');
const output = resolve(process.argv[3] || 'qa-results');
const expectedHeadings = {
  'index.html': 'Dr Zohreh Kaheh',
  'about.html': 'Research, teaching and international collaboration.',
  'contact.html': 'Connect through professional profiles.',
  'teaching.html': 'Making quantitative ideas accessible.',
  'research.html': 'Modelling complex systems. Supporting better decisions.',
  'software.html': 'Research software',
  'publications.html': 'Selected publications',
  'sources.html': 'References & credits.',
  '404.html': 'Let’s get you back to the research.',
};
const viewports = [
  { name: 'desktop-1440', viewport: { width: 1440, height: 1000 }, isMobile: false, hasTouch: false },
  { name: 'mobile-390', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'mobile-320', viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true },
];
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.pdf': 'application/pdf', '.woff': 'font/woff', '.woff2': 'font/woff2' };
const results = { commit: process.env.GITHUB_SHA || null, startedAt: new Date().toISOString(), scope: 'Chromium responsive emulation; not physical-device, WebKit or Firefox testing', pages: [], issues: [], externalLinks: [], sourceManifest: [] };
const addIssue = (page, viewport, check, detail) => results.issues.push({ page, viewport, check, detail });
const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
await mkdir(output, { recursive: true });

// Serve only ordinary website files, without repository metadata or QA dependencies.
const server = createServer(async (req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
    const url = new URL(req.url, 'http://127.0.0.1');
    const pathname = decodeURIComponent(url.pathname);
    const parts = pathname.split('/');
    if (parts.some(p => p.startsWith('.') || p === 'node_modules' || p === 'qa-results')) { res.writeHead(403).end(); return; }
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (relative(root, file).startsWith('..' + sep) || !mime[extname(file)]) { res.writeHead(403).end(); return; }
    let data;
    let code = 200;
    try { data = await readFile(file); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      code = 404;
      data = await readFile(join(root, '404.html'));
    }
    res.writeHead(code, { 'Content-Type': code === 404 ? mime['.html'] : mime[extname(file)], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch { res.writeHead(500).end('Preview server error'); }
});

// DOM text plus measured glyph advances detect the earlier hidden-<br> spacing bug.
function inspectLayout() {
  const normalize = s => s.replace(/\s+/g, ' ').trim();
  const visible = el => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const findings = [];
  const headings = [];
  const width = document.documentElement.clientWidth;
  const scrollWidth = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
  if (scrollWidth > innerWidth + 1) findings.push({ check: 'horizontal-overflow', detail: { innerWidth, width, scrollWidth } });
  for (const el of document.querySelectorAll('h1,h2,h3,.note-title,.note-foot')) {
    const text = normalize(el.innerText);
    if (!visible(el)) { findings.push({ check: 'hidden-heading', detail: text }); continue; }
    const copy = el.cloneNode(true);
    for (const br of copy.querySelectorAll('br')) br.replaceWith(' ');
    const semantic = normalize(copy.textContent);
    if (text !== semantic) findings.push({ check: 'heading-word-separation', detail: { rendered: text, expected: semantic } });
    if (el.clientWidth && el.scrollWidth > el.clientWidth + 1) findings.push({ check: 'heading-clipping', detail: { text, clientWidth: el.clientWidth, scrollWidth: el.scrollWidth } });
    const chars = [];
    const walk = node => {
      if (node.nodeType === Node.TEXT_NODE) {
        for (let i = 0; i < node.textContent.length; i++) chars.push({ value: node.textContent[i], node, offset: i });
      } else if (node.nodeName === 'BR') chars.push({ value: ' ' });
      else for (const child of node.childNodes) walk(child);
    };
    walk(el);
    const rect = char => {
      if (!char.node) return null;
      const range = document.createRange();
      range.setStart(char.node, char.offset); range.setEnd(char.node, char.offset + 1);
      return range.getBoundingClientRect();
    };
    let boundaryChecks = 0;
    for (let i = 1; i < chars.length - 1; i++) {
      if (!/\s/.test(chars[i].value) || /\s/.test(chars[i - 1].value)) continue;
      let next = i;
      while (next < chars.length && /\s/.test(chars[next].value)) next++;
      if (next === chars.length) break;
      const before = rect(chars[i - 1]); const after = rect(chars[next]);
      if (!before?.width || !after?.width) continue;
      boundaryChecks++;
      const overlapY = Math.min(before.bottom, after.bottom) - Math.max(before.top, after.top);
      const sameLine = overlapY > Math.min(before.height, after.height) * 0.6;
      if (sameLine && after.left - before.right < 0.5) findings.push({ check: 'heading-word-gap', detail: { text, boundary: chars.slice(Math.max(0, i - 12), next + 12).map(x => x.value).join(''), gap: after.left - before.right } });
    }
    headings.push({ tag: el.tagName, text, boundaryChecks });
  }
  const outside = [...document.querySelectorAll('main *, nav a, footer *')].filter(el => {
    if (!visible(el) || el.closest('svg') || el.classList.contains('skip-link')) return false;
    const r = el.getBoundingClientRect();
    return r.left < -1 || r.right > innerWidth + 1;
  }).map(el => ({ tag: el.tagName, class: el.className, text: normalize(el.innerText || '').slice(0, 100) }));
  if (outside.length) findings.push({ check: 'elements-outside-viewport', detail: outside.slice(0, 20) });
  const images = [...document.images].filter(el => !el.complete || el.naturalWidth === 0).map(el => el.getAttribute('src'));
  if (images.length) findings.push({ check: 'broken-images', detail: images });
  const ids = [...document.querySelectorAll('[id]')].map(el => el.id);
  const duplicateIds = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (duplicateIds.length) findings.push({ check: 'duplicate-ids', detail: duplicateIds });
  const links = [...document.querySelectorAll('a[href]')].map(a => ({ href: a.href, raw: a.getAttribute('href'), label: normalize(a.innerText || a.getAttribute('aria-label') || ''), region: a.closest('nav') ? 'nav' : a.closest('footer') ? 'footer' : 'content' }));
  return { innerWidth, width, scrollWidth, h1: [...document.querySelectorAll('h1')].map(el => normalize(el.innerText)), headings, links, ids, findings, viewportMeta: document.querySelector('meta[name="viewport"]')?.content };
}

let browser;
try {
  const files = (await readdir(root)).filter(f => f.endsWith('.html')).sort();
  const pages = [];
  for (const file of files) {
    const content = await readFile(join(root, file), 'utf8');
    if (/<h1(?:\s|>)/i.test(content)) pages.push(file);
    else if (file !== 'google0e35955c171c9184.html') addIssue(file, 'all', 'unclassified-html-page', 'No h1; review explicitly before excluding this page.');
  }
  for (const file of Object.keys(expectedHeadings)) if (!pages.includes(file)) addIssue(file, 'all', 'missing-page', file);
  const manifest = async (dir, prefix = '') => {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      if (item.name.startsWith('.') || ['node_modules', 'qa-results'].includes(item.name)) continue;
      const path = join(dir, item.name); const name = prefix + item.name;
      if (item.isDirectory()) await manifest(path, name + '/');
      else if (mime[extname(item.name)]) results.sourceManifest.push({ path: name, sha256: createHash('sha256').update(await readFile(path)).digest('hex') });
    }
  };
  await manifest(root);
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
  results.browserVersion = browser.version();
  for (const profile of viewports) {
    const context = await browser.newContext({ viewport: profile.viewport, isMobile: profile.isMobile, hasTouch: profile.hasTouch, deviceScaleFactor: 1, colorScheme: 'light', reducedMotion: 'reduce', locale: 'en-GB', serviceWorkers: 'block' });
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort('blockedbyclient'));
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    let currentFile = '';
    page.on('pageerror', err => addIssue(currentFile, profile.name, 'page-error', err.message));
    page.on('console', msg => { if (msg.type() === 'error') addIssue(currentFile, profile.name, 'console-error', msg.text()); });
    page.on('requestfailed', req => addIssue(currentFile, profile.name, 'request-failed', { url: req.url(), reason: req.failure()?.errorText }));
    page.on('response', res => { if (res.status() >= 400) addIssue(currentFile, profile.name, 'http-error', { url: res.url(), status: res.status() }); });
    const pageInfo = new Map();
    for (const file of pages) {
      currentFile = file;
      const record = { file, profile: profile.name, viewport: profile.viewport, screenshots: [], navigationChecks: 0 };
      results.pages.push(record);
      try {
        const response = await page.goto(`${origin}/${file}`, { waitUntil: 'load' });
        if (response.status() !== 200) addIssue(file, profile.name, 'page-status', response.status());
        await page.evaluate(() => document.fonts.ready);
        const layout = await page.evaluate(inspectLayout);
        record.layout = layout;
        pageInfo.set('/' + file, layout);
        if (file === 'index.html') pageInfo.set('/', layout);
        for (const f of layout.findings) addIssue(file, profile.name, f.check, f.detail);
        if (layout.innerWidth !== profile.viewport.width) addIssue(file, profile.name, 'viewport-width', layout.innerWidth);
        if (!/width\s*=\s*device-width/.test(layout.viewportMeta || '')) addIssue(file, profile.name, 'viewport-meta', layout.viewportMeta);
        if (layout.h1.length !== 1 || (expectedHeadings[file] && layout.h1[0] !== expectedHeadings[file])) addIssue(file, profile.name, 'primary-heading', { actual: layout.h1, expected: expectedHeadings[file] });
        for (const [label, capture] of [
          ['top', () => page.screenshot({ fullPage: false })],
          ['full', () => page.screenshot({ fullPage: true })],
          ['heading', () => page.locator('h1').screenshot()],
        ]) {
          const image = `${profile.name}-${file.replace('.html', '')}-${label}.png`;
          await writeFile(join(output, image), await capture());
          record.screenshots.push(image);
        }
        if (file !== '404.html') {
          const skip = page.locator('.skip-link');
          await skip.focus();
          await skip.press('Enter');
          const activeId = await page.evaluate(() => document.activeElement?.id);
          if (activeId !== 'main') addIssue(file, profile.name, 'skip-link-focus', activeId);
        }
        const navigable = await page.locator('nav a[href], footer a[href]').evaluateAll(els => els.map(a => ({ href: a.href, text: a.textContent.trim() })));
        for (let i = 0; i < navigable.length; i++) {
          const target = new URL(navigable[i].href);
          if (target.origin !== origin) { addIssue(file, profile.name, 'unexpected-external-navigation', navigable[i]); continue; }
          await page.goto(`${origin}/${file}`, { waitUntil: 'load' });
          await page.locator('nav a[href], footer a[href]').nth(i).click();
          await page.waitForURL(target.href);
          if (!await page.locator('main').isVisible()) addIssue(file, profile.name, 'navigation-main-hidden', navigable[i]);
          record.navigationChecks++;
        }
      } catch (error) { addIssue(file, profile.name, 'page-test-exception', error.message); }
    }
    // Validate every internal hyperlink and fragment; external destinations are inventoried only.
    const checkedURLs = new Map();
    for (const [source, layout] of pageInfo) {
      for (const link of layout.links) {
        const url = new URL(link.href);
        if (url.origin !== origin) {
          if (!['https:', 'mailto:'].includes(url.protocol)) addIssue(source, profile.name, 'unsafe-link-scheme', link);
          results.externalLinks.push({ source, href: url.href, label: link.label });
          continue;
        }
        if (!link.label) addIssue(source, profile.name, 'empty-link-label', link);
        const resource = url.origin + url.pathname + url.search;
        if (!checkedURLs.has(resource)) {
          const response = await context.request.get(resource);
          checkedURLs.set(resource, response.status());
        }
        if (checkedURLs.get(resource) !== 200) addIssue(source, profile.name, 'broken-internal-link', { href: url.href, status: checkedURLs.get(resource) });
        if (url.hash) {
          const target = pageInfo.get(url.pathname);
          if (!target || !target.ids.includes(decodeURIComponent(url.hash.slice(1)))) addIssue(source, profile.name, 'broken-fragment', url.href);
        }
      }
    }
    const verification = await context.request.get(`${origin}/google0e35955c171c9184.html`);
    if (verification.status() !== 200 || (await verification.text()).trim() !== 'google-site-verification: google0e35955c171c9184.html') addIssue('google0e35955c171c9184.html', profile.name, 'google-verification-file', 'Unexpected status or content');
    await context.close();
  }
} catch (error) { addIssue('run', 'all', 'fatal', error.stack || error.message); }
finally {
  if (browser) await browser.close();
  server.closeAllConnections();
  if (server.listening) await new Promise(ok => server.close(ok));
  results.finishedAt = new Date().toISOString();
  results.externalLinks = [...new Map(results.externalLinks.map(x => [x.source + x.href, x])).values()];
  results.passed = results.issues.length === 0;
  await writeFile(join(output, 'results.json'), JSON.stringify(results, null, 2));
  const summary = `# Responsive QA\n\nCommit: ${results.commit || 'local'}\n\nAutomated result: ${results.passed ? 'PASS' : 'FAIL'}\n\nPage/viewport combinations: ${results.pages.length}\n\nIssues: ${results.issues.length}\n\n${results.scope}.\n\nReview the top, full-page and heading screenshots before publication. External links were inventoried, not contacted. This workflow does not deploy.\n\n`;
  await writeFile(join(output, 'summary.md'), summary);
  if (process.env.GITHUB_STEP_SUMMARY) await writeFile(process.env.GITHUB_STEP_SUMMARY, summary);
  const gallery = results.pages.map(r => `<section><h2>${esc(r.file)} — ${esc(r.profile)}</h2><p>${r.navigationChecks} navigation/footer clicks checked</p>${r.screenshots.map(f => `<figure><a href="${esc(f)}"><img loading="lazy" src="${esc(f)}" alt="${esc(f)}"></a><figcaption>${esc(f)}</figcaption></figure>`).join('')}</section>`).join('');
  await writeFile(join(output, 'review.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Responsive QA evidence</title><style>body{font:16px/1.6 system-ui;margin:32px;max-width:1600px}section{border-top:1px solid #ccc;padding-top:20px}figure{display:inline-block;vertical-align:top;max-width:46%;margin:12px}img{max-width:100%;max-height:900px;object-fit:contain;object-position:top;border:1px solid #ccd}figcaption{overflow-wrap:anywhere}pre{white-space:pre-wrap}@media(max-width:600px){figure{max-width:100%;margin:12px 0}}</style><h1>Responsive QA evidence</h1><p>${esc(results.scope)}</p><p>Commit: ${esc(results.commit || 'local')}. Automated result: ${results.passed ? 'PASS' : 'FAIL'}. Visual review is required before publication.</p><details open><summary>${results.issues.length} issues</summary><pre>${esc(JSON.stringify(results.issues, null, 2))}</pre></details>${gallery}`);
  console.log(`QA ${results.passed ? 'PASS' : 'FAIL'}: ${results.pages.length} page/viewport combinations; ${results.issues.length} issues. Evidence: ${output}`);
  for (const issue of results.issues) console.log(JSON.stringify(issue));
  process.exitCode = results.passed ? 0 : 1;
}
