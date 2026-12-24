import { readFile, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Without a list, a browser finds each script only after reading the one that imports it, so a
 * first visit waits one round trip per level. This writes the whole list into each page.
 * Run it after changing an import: `node scripts/write-preloads.js`. test/preloads.test.js checks it.
 */
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const PAGES = ['index.html', 'game.html', 'watch.html', 'variants.html', 'puzzles.html', 'library.html'];
const BOT_PAGES = new Set(['index.html', 'game.html', 'watch.html']);
const LINKS = /(?:  <link rel="modulepreload"[^\n]*\n)+/;

async function graph(entries) {
  const found = [];
  for (let level = entries; level.length;) {
    const next = [];
    for (const file of level) {
      if (found.includes(file)) continue;
      found.push(file);
      const source = await readFile(resolve(root, file), 'utf8');
      for (const [, path] of source.matchAll(/^\s*(?:import|export)\s(?:[^'";]*?\sfrom\s*)?['"](\.[^'"]+)['"]/gm)) {
        next.push(relative(root, resolve(root, dirname(file), path)));
      }
    }
    level = next;
  }
  return found;
}

export async function withPreloads(page) {
  const html = await readFile(resolve(root, page), 'utf8');
  const entries = [...html.matchAll(/<script type="module" src="\.\/([^"]+)"/g)].map((match) => match[1]).reverse();
  // What draws the page first, then what answers a move.
  const files = await graph(entries);
  if (BOT_PAGES.has(page)) files.push(...(await graph(['src/bot-worker.js'])).filter((file) => !files.includes(file)));
  const links = files.map((file) => `  <link rel="modulepreload" href="./${file}">\n`).join('');
  const plain = html.replace(LINKS, '');
  return { html, wanted: plain.replace('</head>\n', () => `${links}</head>\n`), files };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const page of PAGES) {
    const { wanted, files } = await withPreloads(page);
    await writeFile(resolve(root, page), wanted);
    console.log(page, files.length);
  }
}
