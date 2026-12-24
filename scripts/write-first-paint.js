import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

/**
 * Puts into index.html the few rules its header and opening board need, so they show as soon as the page arrives and not
 * after the style sheets. The rules are taken from those sheets: do not edit them in the page. Run this after changing
 * how the header or the board looks: `node scripts/write-first-paint.js`. e2e/first-visit.spec.js fails when they differ.
 * CHROMIUM names a browser when Playwright's own is not installed.
 */
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), page = resolve(root, 'index.html');
const SHEETS = ['vendor/basecoat/basecoat-nova.cdn.min.css', 'styles.css', 'ui.css', 'table.css'];
const VIEWS = [[360, 560], [412, 664], [390, 844], [768, 1024], [844, 390], [1024, 600], [1440, 900]];
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript' };
const STYLE = /  <style>[^<]*<\/style>\n/;

/** Runs in the page. Every rule that could touch the scope, flat, with the conditions it stands under. */
function collect() {
  const scope = window.scope(), layers = [], found = [];
  const split = (text) => { const parts = ['']; let depth = 0; for (const c of text) { if (c === '(' || c === '[') depth += 1; if (c === ')' || c === ']') depth -= 1; if (c === ',' && !depth) parts.push(''); else parts[parts.length - 1] += c; } return parts.map((part) => part.trim()); };
  const touches = (selector) => {
    if (/:(hover|active|focus|focus-visible|focus-within|placeholder|file-selector|-webkit|-moz)/.test(selector.replace(/:not\([^()]*\)/g, ''))) return false;
    const plain = selector.replace(/::?(before|after)\b/g, '').replaceAll('[data-theme="dark"]', '') || '*';
    try { return scope.some((element) => element.matches(plain)); } catch { return false; }
  };
  const walk = (rules, wraps, parent) => {
    for (const rule of rules) {
      if (rule instanceof CSSLayerStatementRule) layers.push(...rule.nameList);
      else if (rule instanceof CSSLayerBlockRule) { layers.push(rule.name); walk(rule.cssRules, [...wraps, `@layer ${rule.name}`], parent); }
      else if (rule instanceof CSSMediaRule) { if (!/print|hover|reduced|contrast|forced/.test(rule.conditionText)) walk(rule.cssRules, [...wraps, `@media ${rule.conditionText}`], parent); }
      else if (rule instanceof CSSSupportsRule) walk(rule.cssRules, [...wraps, `@supports ${rule.conditionText}`], parent);
      else if (window.CSSNestedDeclarations && rule instanceof CSSNestedDeclarations) found.push({ wraps, selector: parent, body: rule.style.cssText });
      else if (rule instanceof CSSStyleRule) {
        const own = parent ? split(rule.selectorText).map((part) => part.includes('&') ? part.replaceAll('&', `:is(${parent})`) : `:is(${parent}) ${part}`).join(', ') : rule.selectorText;
        const selector = split(own).filter(touches).join(', ');
        if (!selector) continue;
        if (rule.style.length) found.push({ wraps, selector, body: rule.style.cssText });
        walk(rule.cssRules, wraps, own);
      }
    }
  };
  for (const sheet of document.styleSheets) walk(sheet.cssRules, [], '');
  return { layers: [...new Set(layers)], found };
}

/** Runs in the page: what a visitor would see of the scope. */
function look() {
  const PAINT = ['display', 'visibility', 'opacity', 'color', 'backgroundColor', 'backgroundImage', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textAlign', 'textDecorationLine', 'textTransform', 'textOverflow', 'overflowX', 'overflowY', 'whiteSpace', 'borderTopWidth', 'borderTopStyle', 'borderTopColor', 'borderBottomWidth', 'borderBottomStyle', 'borderBottomColor', 'borderLeftWidth', 'borderLeftColor', 'borderTopLeftRadius', 'borderBottomRightRadius', 'boxShadow', 'outlineStyle', 'filter', 'fill', 'transform', 'listStyleType', 'content', 'position', 'zIndex', 'width', 'height', 'boxSizing'];
  return JSON.stringify(window.scope().map((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    const shown = (pseudo) => { const style = getComputedStyle(element, pseudo); return pseudo && style.content === 'none' ? 0 : PAINT.map((name) => style[name]); };
    // How far the page goes on depends on what is under the board, which is not part of this.
    if (element.matches('html, body, main, #home')) return [left, width, shown().slice(0, PAINT.length - 3)];
    return [left, top, width, height, shown(), shown('::before'), shown('::after')];
  }));
}

/** Splits at the semicolons between declarations, not at those inside a data URL. */
function declarations(body) {
  const parts = [''];
  let depth = 0, quote = '';
  for (const [i, c] of [...body].entries()) {
    if (quote) { if (c === quote && body[i - 1] !== '\\') quote = ''; }
    else if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth += 1;
    else if (c === ')') depth -= 1;
    else if (c === ';' && !depth) { parts.push(''); continue; }
    parts[parts.length - 1] += c;
  }
  return parts.map((part) => part.trim());
}

function write({ layers, found }) {
  // Only the custom properties that something kept still reads.
  let rules = found;
  for (let before = -1; before !== JSON.stringify(rules).length;) {
    before = JSON.stringify(rules).length;
    const used = new Set(rules.flatMap(({ body }) => [...body.matchAll(/var\(\s*(--[\w-]+)/g)].map((match) => match[1])));
    rules = rules.map((rule) => ({ ...rule, body: declarations(rule.body).filter((line) => line && (!line.trim().startsWith('--') || used.has(line.split(':')[0].trim()))).join(';') })).filter((rule) => rule.body);
  }
  const text = rules.map(({ wraps, selector, body }) => {
    // Before any script, the system's preference is all there is to know about the theme.
    const dark = selector.includes('[data-theme="dark"]');
    const all = dark ? ['@media (prefers-color-scheme: dark)', ...wraps] : wraps;
    return `${all.map((wrap) => `${wrap}{`).join('')}${selector.replaceAll('[data-theme="dark"]', ':not([data-theme="light"])')}{${body}}${'}'.repeat(all.length)}`;
  }).join('\n');
  return `${layers.length ? `@layer ${layers.join(', ')};\n` : ''}${text}`;
}

const inlinePiece = async (html) => {
  for (const [image, classes, file] of [...html.matchAll(/<img class="([^"]+)" src="\.\/(assets\/pieces\/\w+\.svg)"[^>]*>/g)]) {
    const svg = (await readFile(resolve(root, file), 'utf8')).trim().replace(' xmlns="http://www.w3.org/2000/svg"', '').replace('<svg', `<svg class="${classes}" aria-hidden="true"`);
    html = html.replace(image, () => svg);
  }
  return html;
};

const bare = (await inlinePiece(await readFile(page, 'utf8'))).replace(STYLE, '').replace(/style-src 'self'[^;]*;/, "style-src 'self';");
const server = createServer(async ({ url }, response) => {
  const path = url.split('?')[0].slice(1);
  try {
    const body = path ? await readFile(resolve(root, path)) : bare;
    response.writeHead(200, { 'content-type': TYPES[extname(path || 'a.html')] ?? 'application/octet-stream' }).end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const pages = await Promise.all(VIEWS.flatMap(([width, height]) => ['light', 'dark'].map(async (theme) => {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, bypassCSP: true, serviceWorkers: 'block' });
  await context.addInitScript(() => { window.scope = () => [document.documentElement, document.body, ...document.querySelectorAll('main, main > header, main > header *, #home, #lobby-table, #lobby-table *')].filter((element) => !element.closest('svg') || element.matches('svg')); });
  const view = await context.newPage();
  await view.route('**/src/**', (route) => route.abort());
  await view.goto(`http://127.0.0.1:${server.address().port}/`);
  await view.evaluate((name) => { window.still = new CSSStyleSheet(); window.still.replaceSync('*, *::before, *::after { transition:none !important }'); document.adoptedStyleSheets = [window.still]; document.documentElement.dataset.theme = name; }, theme);
  return { view, wanted: await view.evaluate(look) };
})));
const all = await pages[0].view.evaluate(collect);
for (const { view } of pages) await view.evaluate((theme) => { document.querySelectorAll('link[rel=stylesheet]').forEach((link) => link.remove()); if (theme) delete document.documentElement.dataset.theme; }, true);
const same = async (found, explain = false) => {
  const css = write({ ...all, found });
  const seen = await Promise.all(pages.map(({ view }) => view.evaluate(([text, body]) => { const sheet = new CSSStyleSheet(); sheet.replaceSync(text); document.adoptedStyleSheets = [sheet, window.still]; return new Function(`return (${body})()`)(); }, [css, look.toString()])));
  if (explain) seen.forEach((text, i) => {
    const now = JSON.parse(text), wanted = JSON.parse(pages[i].wanted), at = now.findIndex((item, n) => JSON.stringify(item) !== JSON.stringify(wanted[n]));
    if (at >= 0) console.log(`view ${i}, element ${at}`, wanted[at].map((item, n) => [item, now[at][n]]).filter(([a, b]) => JSON.stringify(a) !== JSON.stringify(b)).map(([a, b]) => Array.isArray(a) && Array.isArray(b) ? a.map((x, n) => [n, x, b[n]]).filter(([, x, y]) => x !== y) : [a, b]));
  });
  return seen.every((text, i) => text === pages[i].wanted);
};
let kept = all.found;
if (!await same(kept, true)) throw new Error('The rules found do not draw the page as its style sheets do');
for (let size = 32; size >= 1; size = Math.floor(size / 2)) {
  for (let at = kept.length - size; at > -size; at -= size) {
    const fewer = kept.filter((_, i) => i < at || i >= at + size);
    if (await same(fewer)) kept = fewer;
  }
}
await browser.close();
server.close();
// What stands under the board waits for its own style sheet: table.css shows it.
const css = `\n${write({ ...all, found: kept })}\n#home > .rail, .site-foot { visibility:hidden }\n`;
const hash = createHash('sha256').update(css).digest('base64');
await writeFile(page, bare.replace("style-src 'self';", () => `style-src 'self' 'sha256-${hash}';`).replace('  <link rel="modulepreload"', (link) => `  <style>${css}</style>\n${link}`));
console.log(`${all.found.length} rules looked at, ${kept.length} kept, ${css.length} bytes`);
