import { test, expect } from '@playwright/test';
import { closeRules, openLesson, stepping } from './rules-dialog.js';

for (const language of ['en', 'ja']) {
  for (const theme of ['light', 'dark']) {
    test(`shared UI fits all six pages in ${language} / ${theme}`, async ({ page }) => {
      await page.addInitScript(({ language, theme }) => {
        localStorage.setItem('schness-language', language);
        localStorage.setItem('schness-theme', theme);
        localStorage.setItem('schness-tutorial-seen', '1');
      }, { language, theme });
      for (const path of ['/', '/watch.html', '/variants.html', '/library.html', '/puzzles.html', '/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot']) {
        await page.goto(path);
        await expect(page.locator('[data-language-toggle]')).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('lang', language);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.locator('[data-language-toggle]')).toHaveClass(/\bbtn\b/);
        const dimensions = await page.evaluate(() => ({
          content: document.documentElement.scrollWidth,
          screen: window.innerWidth,
          headerTargets: [...document.querySelectorAll('header .btn')]
            .filter((button) => button.getClientRects().length)
            .map((button) => button.getBoundingClientRect().height),
        }));
        expect(dimensions.content, path).toBeLessThanOrEqual(dimensions.screen + 1);
        if (path === '/puzzles.html') {
          const inset = await page.locator('.puzzle-settings').evaluate((settings) => {
            // On a wide window the settings sit in the panel, which holds the inset for all of it.
            const panel = settings.closest('.puzzle-panel');
            const card = getComputedStyle(panel).display === 'contents' ? settings : panel;
            const bounds = card.getBoundingClientRect();
            const levels = card.querySelector('.puzzle-levels').getBoundingClientRect();
            return { left: levels.left - bounds.left, right: bounds.right - levels.right,
              padding: parseFloat(getComputedStyle(card).paddingLeft) };
          });
          expect(inset.padding).toBeGreaterThanOrEqual(16);
          expect(inset.left).toBeGreaterThanOrEqual(16);
          expect(inset.right).toBeGreaterThanOrEqual(16);
        }
        for (const height of dimensions.headerTargets) expect(height, path).toBeGreaterThanOrEqual(44);
        const boards = page.locator('[data-schness-board="true"]');
        for (let index = 0; index < await boards.count(); index += 1) {
          await expect(boards.nth(index).locator('.square.btn')).toHaveCount(0);
        }
      }
    });
  }
}
test('the puzzle panel puts the task first, lines up its parts, and boxes nothing twice', async ({ page }) => {
  await page.goto('/puzzles.html');
  await expect(page.locator('#puzzle-status')).toHaveText(/^\d+ puzzles left in this shuffle$/, { timeout: 15_000 });
  const look = await page.evaluate(() => {
    const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    const feedback = getComputedStyle(document.querySelector('#puzzle-feedback'));
    const settings = getComputedStyle(document.querySelector('.puzzle-settings'));
    return {
      feedback: [feedback.borderTopWidth, feedback.backgroundColor],
      icon: document.querySelector('#puzzle-feedback-icon').getClientRects().length,
      wide: getComputedStyle(document.querySelector('.puzzle-panel')).display !== 'contents',
      settingsSides: [settings.borderLeftWidth, settings.borderTopLeftRadius],
      lefts: ['#puzzle-prompt', '#puzzle-status', '#puzzle-next', '.puzzle-levels'].map((selector) => Math.round(box(selector).left)),
      settingsBelowTask: box('.puzzle-settings').top > box('#puzzle-prompt').bottom,
      settingsBelowBoard: box('.puzzle-settings').top > box('#puzzle-board').bottom,
    };
  });
  expect(look.feedback).toEqual(['0px', 'rgba(0, 0, 0, 0)']);
  expect(look.icon).toBe(0);
  expect(look.settingsBelowTask).toBe(true);
  if (!look.wide) return expect(look.settingsBelowBoard).toBe(true);
  expect(look.settingsSides).toEqual(['0px', '0px']);
  expect(new Set(look.lefts).size).toBe(1);
  // Answering a puzzle does not push the buttons around.
  const before = await page.locator('#puzzle-next').boundingBox();
  await page.locator('#puzzle-reveal').click();
  await expect(page.locator('#puzzle-status')).toHaveText('Solution shown. Try the next puzzle when ready.', { timeout: 10_000 });
  expect(await page.locator('#puzzle-next').boundingBox()).toEqual(before);
});

test('arena selects have inset arrows and reserves clear the board', async ({ page }) => {
  await page.goto('/watch.html');
  const select = page.locator('select.select').first();
  const style = await select.evaluate(el => ({ padding: parseFloat(getComputedStyle(el).paddingRight), position: getComputedStyle(el).backgroundPosition }));
  expect(style.padding).toBeGreaterThanOrEqual(40);
  expect(style.position).toContain('16px');
  const spacing = await page.locator('.watch-stage').evaluate(el => {
    const seats = el.querySelectorAll('.watch-player');
    const board = el.querySelector('.board-frame').getBoundingClientRect();
    return { top: board.top - seats[0].getBoundingClientRect().bottom, bottom: seats[1].getBoundingClientRect().top - board.bottom };
  });
  expect(spacing.top).toBeGreaterThanOrEqual(9);
  expect(spacing.bottom).toBeGreaterThanOrEqual(9);
});

test('every desktop modal is viewport centered', async ({ page }) => {
  test.skip(page.viewportSize().width <= 760, 'Desktop placement only');
  for (const path of ['/', '/watch.html', '/variants.html', '/library.html', '/puzzles.html', '/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot']) {
    await page.goto(path);
    const ids = await page.locator('dialog').evaluateAll(dialogs => dialogs.map(dialog => dialog.id));
    for (const id of ids) {
      const geometry = await page.evaluate(id => {
        const dialog = document.getElementById(id);
        document.querySelectorAll('dialog[open]').forEach(open => open.close());
        dialog.showModal();
        const r = dialog.getBoundingClientRect();
        const result = { x: Math.abs(r.left + r.width / 2 - innerWidth / 2), y: Math.abs(r.top + r.height / 2 - innerHeight / 2) };
        dialog.close();
        return result;
      }, id);
      expect(geometry.x, path + '#' + id).toBeLessThanOrEqual(2);
      expect(geometry.y, path + '#' + id).toBeLessThanOrEqual(2);
    }
  }
});

test('Rules is available everywhere with an interactive board inside the modal', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('schness-tutorial-seen', '1'));
  for (const path of ['/', '/watch.html', '/variants.html', '/library.html', '/puzzles.html', '/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot']) {
    await page.goto(path);
    await page.locator('header [data-open-rules]').click();
    await expect(page.locator('#rules-dialog')).toBeVisible();
    await expect(page.locator('#rules-dialog #demo-board')).toBeVisible();
    await expect(page.locator('#rules-dialog .coordinate-option')).toHaveCount(0);
    // It opens on rule 1's lesson now — the geometry, with both kings on the
    // board and the square names showing — so there is nothing to place yet.
    await expect(page.locator('#rules-dialog #demo-board .piece')).toHaveCount(2);
    await expect(page.locator('#rules-demo')).toHaveAttribute('data-coordinates', 'true');
    for (const [lesson, heading] of [['board', 'The board is 4 × 4'], ['kings', 'Kings go down first'],
      ['deploy', 'Two actions every turn'], ['capture', 'You keep what you capture']]) {
      await expect(page.locator('.rules-list li').filter({ has: page.locator(`[data-lesson="${lesson}"]`) })).toContainText(heading);
    }
    await openLesson(page, 'kings');
    await expect(page.locator('#rules-dialog #demo-board .square.placement')).toHaveCount(4);
    await page.locator('#demo-board .square.placement').first().click();
    await expect(page.locator('#demo-board .piece-black')).toHaveCount(1, { timeout: 10000 });
    await closeRules(page);
    await expect(page.locator('#rules-dialog')).not.toBeVisible();
  }
});

const PAGES = ['/', '/watch.html', '/variants.html', '/library.html', '/puzzles.html',
  '/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot'];

for (const language of ['en', 'ja']) {
  test(`the header is one order and the wordmark never vanishes in ${language}`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('schness-language', value), language);
    const orders = [];
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.locator('[data-language-toggle]')).toBeVisible();
      // The brand was the only shrinkable item in a nowrap flex row, so at
      // 390px the nav won and the wordmark collapsed to zero width — it did
      // not truncate, it disappeared. Measured, because a rule in the sheet
      // said it was `flex: 0 1 auto` and that read as fine.
      // A match on a phone gives that room to the game's name, and keeps the mark.
      const match = path.startsWith('/game.html') && page.viewportSize().width < 760;
      const box = await page.locator(match ? '.brand-glyph' : '.brand-word').boundingBox();
      expect(box.width, `${path} brand width`).toBeGreaterThan(match ? 20 : 40);
      if (match) await expect(page.locator('#room-name')).toBeVisible();
      orders.push(await page.evaluate(() => [...document.querySelectorAll('header .header-actions > *')]
        .filter((element) => element.getClientRects().length)
        .map((element) => element.dataset.openRules !== undefined ? 'rules'
          : element.dataset.themeToggle !== undefined ? 'theme'
            : element.dataset.languageToggle !== undefined ? 'language'
              : element.classList.contains('header-rule') ? 'rule' : 'page-control')
        .join(' ')));
    }
    // Muscle memory broke on every navigation: index went language · theme ·
    // Rules while watch and library went Rules · language · theme. Sound and
    // Install are page controls that only exist on one page each, so the
    // shared skeleton is what has to match: rules, theme, … rule, language.
    for (const order of orders) {
      expect(order.startsWith('rules theme')).toBe(true);
      expect(order.endsWith('rule language')).toBe(true);
      expect(order.replace(/ ?page-control/g, '')).toBe('rules theme rule language');
    }
  });
}

test('the destinations are real links, not JavaScript navigations', async ({ page }) => {
  await page.goto('/');
  // Nothing on this site used to be a link: three of the four lobby cards and
  // every nav destination went through window.location.assign, so there was no
  // cmd-click, no copy-link-address, no hover preview and nothing to crawl.
  for (const [id, href] of [['bot-arena', 'watch.html'], ['choose-variant', 'variants.html'], ['browse-games', 'library.html'],
    ['solve-puzzles', 'puzzles.html']]) {
    const card = page.locator(`#${id}`);
    await expect(card).toHaveJSProperty('tagName', 'A');
    await expect(card).toHaveAttribute('href', `./${href}`);
  }
  // The online card opens a dialog, which is what a button is for.
  await expect(page.locator('#play-online')).toHaveJSProperty('tagName', 'BUTTON');
  for (const path of PAGES) {
    await page.goto(path);
    const nav = page.locator('header nav.site-nav');
    // Starting a game against a person is the destination people want, and it
    // used to be reachable from the lobby and nowhere else. A bare "Play" next
    // to it earned nothing — the wordmark is already the way home.
    await expect(nav.locator('a')).toHaveCount(5);
    for (const href of ['./index.html#online', './watch.html', './variants.html', './puzzles.html', './library.html']) {
      await expect(nav.locator(`a[href="${href}"]`)).toHaveCount(1);
    }
  }
});

test('Online is a destination from every page, and the lobby opens it in place', async ({ page }, testInfo) => {
  for (const path of PAGES) {
    await page.goto(path);
    // During a match on a phone the board keeps the screen: the game page's
    // nav is there for a screen reader and the keyboard, clipped to 1px. It is
    // the one page where Online is not a thing you can tap.
    const clipped = await page.locator('.site-nav').evaluate((nav) => nav.getBoundingClientRect().width <= 1);
    if (clipped) {
      expect(testInfo.project.name).toBe('mobile');
      expect(path).toContain('/game.html');
      await expect(page.locator('.site-nav a[data-online-link]')).toHaveAttribute('href', './index.html#online');
      continue;
    }
    await page.locator('.site-nav a[data-online-link]').click();
    // The lobby replaces the hash in place, so it stays on "/" there.
    await expect(page).toHaveURL(/(index\.html)?#online$/);
    await expect(page.locator('#online-setup')).toHaveJSProperty('open', true);
    // From the lobby it is not a navigation, and closing it takes the hash
    // back off — otherwise a refresh reopens a dialog nobody asked for.
    await page.locator('#online-setup-close').click();
    await expect(page).not.toHaveURL(/#online$/);
    await page.locator('.site-nav a[data-online-link]').click();
    await expect(page.locator('#online-setup')).toHaveJSProperty('open', true);
    await page.locator('#online-setup-close').click();
  }
});

test('every page heading names the page, not the site', async ({ page }) => {
  const titles = {
    '/': 'Play Schness',
    '/watch.html': 'Bot arena',
    '/variants.html': 'Choose your variant',
    '/library.html': 'Game library',
    '/puzzles.html': 'Find the checkmate',
    '/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot': 'Your match',
  };
  for (const path of PAGES) {
    await page.goto(path);
    // Heading navigation used to announce "Schness" five times and never the
    // page: every h1 was the site name and the real title was an h2.
    const headings = page.locator('main h1');
    await expect(headings).toHaveCount(1);
    await expect(headings).toHaveText(titles[path]);
  }
});

test('the rules dialog opens at the top with the board it teaches whole', async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path);
    await page.locator('header [data-open-rules]').click();
    await expect(page.locator('#rules-dialog')).toBeVisible();
    // The first thing a new visitor saw was rule 2's heading clipped at the
    // top and the demo board cut off at the bottom: the dialog handed itself
    // over scrolled to the middle of itself.
    const fit = await page.evaluate(() => {
      const body = document.querySelector('#rules-dialog .dialog-body');
      const board = document.querySelector('#demo-board').getBoundingClientRect();
      const view = body.getBoundingClientRect();
      return { scrollTop: body.scrollTop, top: board.top - view.top, bottom: view.bottom - board.bottom };
    });
    expect(fit.scrollTop, `${path} opens scrolled`).toBe(0);
    if (page.viewportSize().width > 760) {
      // Two columns: the rules read on the left while the board they teach is
      // whole on the right. On a phone there is one column and no width for
      // both, so the rules come first and the board is a scroll away.
      expect(fit.top, `${path} demo board clipped at the top`).toBeGreaterThanOrEqual(-1);
      expect(fit.bottom, `${path} demo board cut off at the bottom`).toBeGreaterThanOrEqual(-1);
    } else {
      await expect(page.locator('#rules-dialog .rules-list > li').first()).toBeInViewport();
    }
    await expect(page.locator('#rules-dialog .rules-list > li')).toHaveCount(4);
    await expect(page.locator('#rules-dialog .rule-demo-trigger')).toHaveCount(4);
    if (await stepping(page)) {
      // One rule per screen, and the foot carries Back / Next instead of the
      // note — there is no room for both, and the controls win.
      await expect(page.locator('#rules-dialog .rules-list > li:not([hidden])')).toHaveCount(1);
      await expect(page.locator('#rules-step-count')).toHaveText('Rule 1 of 4');
    } else {
      await expect(page.locator('#rules-dialog .dialog-foot')).toContainText('reopen this from');
    }
    await closeRules(page);
    await expect(page.locator('#rules-dialog')).toBeHidden();
  }
});

test('there are four button roles and nothing draws its own rectangle', async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path);
    const roles = await page.evaluate(() => {
      const seen = new Set();
      for (const button of document.querySelectorAll('.btn')) {
        seen.add(button.dataset.variant || 'secondary');
      }
      return [...seen];
    });
    for (const role of roles) {
      expect(['primary', 'secondary', 'ghost', 'icon'], `${path} has role "${role}"`).toContain(role);
    }
    // Every .btn resolves to a shared radius; seven near-identical rectangles
    // each restating one is how they drift apart. A square-cornered button is
    // allowed only inside a group that carries the radius for it.
    const odd = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const allowed = new Set(['--radius-control', '--radius-card', '--radius-pill']
        .map((token) => root.getPropertyValue(token).trim()));
      return [...document.querySelectorAll('.btn')]
        .filter((button) => button.getClientRects().length)
        .map((button) => {
          const radius = getComputedStyle(button).borderTopLeftRadius;
          if (allowed.has(radius)) return null;
          const grouped = button.parentElement
            && allowed.has(getComputedStyle(button.parentElement).borderTopLeftRadius);
          if (radius === '0px' && grouped) return null;
          return `${button.id || button.textContent.trim().slice(0, 18)} at ${radius}`;
        })
        .filter(Boolean);
    });
    expect(odd, path).toEqual([]);
  }
});

test('disabled is drawn, not dimmed', async ({ page }) => {
  await page.goto('/watch.html');
  for (const control of ['#watch-previous', '#watch-live', '#watch-branch']) {
    const style = await page.locator(control).evaluate((element) => ({
      opacity: getComputedStyle(element).opacity,
      background: getComputedStyle(element).backgroundColor,
    }));
    // opacity on a coloured button produces a different colour on every
    // background it happens to sit on.
    expect(style.opacity, control).toBe('1');
  }
});

test('the board in the rules dialog and the board in a game are the same object', async ({ page }) => {
  const frameOf = async (selector) => page.locator(selector).evaluate((board) => {
    const style = getComputedStyle(board);
    return {
      border: `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}`,
      radius: style.borderTopLeftRadius,
      shadow: style.boxShadow,
      light: getComputedStyle(board).getPropertyValue('--board-light').trim(),
      dark: getComputedStyle(board).getPropertyValue('--board-dark').trim(),
    };
  });
  await page.goto('/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot');
  const match = await frameOf('#board');
  await page.locator('header [data-open-rules]').click();
  await expect(page.locator('#demo-board')).toBeVisible();
  const taught = await frameOf('#demo-board');
  // An 8px frame with a two-layer shadow in the dialog against a 1px hairline
  // in a match made the most identifying object on the site look like it came
  // from two different products.
  expect(taught).toEqual(match);
  expect(match.shadow).toBe('none');

  for (const [path, selector] of [['/watch.html', '#watch-board'], ['/puzzles.html', '#puzzle-board']]) {
    await page.goto(path);
    expect(await frameOf(selector), path).toEqual(match);
  }
});

test('nothing on the Japanese site is left in English', async ({ page }) => {
  // Three separate parity bugs have shipped this way: CHECK/CHECKMATE living in
  // CSS content, the rules stepper's own chrome, and a library count whose
  // pattern could not match its own thousands separator. Each was invisible to
  // a test that checked one string at a time, so this checks every string.
  await page.addInitScript(() => localStorage.setItem('schness-language', 'ja'));
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
    await page.waitForTimeout(600);
    const english = await page.evaluate(() => {
      const found = new Set();
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walk.nextNode(); node; node = walk.nextNode()) {
        const element = node.parentElement;
        if (!element || element.closest('script,style')) continue;
        if (!element.offsetParent && getComputedStyle(element).position !== 'fixed') continue;
        const text = node.textContent.trim();
        if (text.length < 2) continue;
        // Anything holding a Japanese character has been through i18n.
        if (/[　-鿿＀-￯]/.test(text)) continue;
        // Numbers, separators, the language toggle (which names the language it
        // switches *to*), and the AI names, which are proper nouns.
        if (/^[\d\s.,:·×%#/+—–-]+$/.test(text)) continue;
        if (/^(EN|Schness|Sharp|Learning|Steady|Greedy|Random|v\d|White|Black)/.test(text)) continue;
        found.add(text.slice(0, 60));
      }
      return [...found];
    });
    expect(english, `${path} has untranslated text`).toEqual([]);
  }
});
