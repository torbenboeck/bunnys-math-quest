/* T-311 — landscape / free-form + edge-to-edge hardening gate.
   Android 16+ ignores the TWA wrapper's portrait lock on large screens and the wrapper draws
   edge-to-edge, so the game has to survive a window that is WIDER THAN TALL. This suite drives
   the real built index.html at 900x600 and 1280x800 and asserts:
     - the page never overflows horizontally, and vertical overflow is always scrollable
     - the board (levels 1 / 36 / 100) fits BOTH axes — no clipping below the fold
     - the HUD icon bar sits fully above the board, on-screen, with >=44px touch targets
     - the top chrome / HUD / icon bar / board never overlap each other
     - the win and lose overlay panels land fully inside the viewport, clear of the icon bar
     - the level picker and the rules overlay stay inside the viewport and scroll internally
     - no page errors anywhere
   Plus a static gate on the BUILT artifact: viewport-fit=cover and the env(safe-area-inset-*)
   insets survive CSS minification (calc() needs the spaces around '+' that minifyCss used to eat).
   Screenshots for manual QA land in docs/reviews/screenshots/t-311-landscape/.
   HARDEN ONLY: this asserts nothing is broken in landscape — it does not assert a landscape layout. */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { URL, BUILT_PATH, REPO, bfsPath } from './helpers.mjs';

let problems = 0;
const note = (c, m) => { if (c) { console.log('  ✓ ' + m); } else { problems++; console.log('  ✗ FAIL: ' + m); } };

const SHOTS = path.join(REPO, 'docs', 'reviews', 'screenshots', 't-311-landscape');
fs.mkdirSync(SHOTS, { recursive: true });

/* ---------- 0) built-artifact gate: the edge-to-edge opt-in has to survive the build ---------- */
console.log('\n=== built artifact (index.html) ===');
{
  const built = fs.readFileSync(BUILT_PATH, 'utf8');
  const meta = (built.match(/<meta name="viewport"[^>]*>/i) || [''])[0];
  note(/viewport-fit=cover/.test(meta), `viewport meta opts into the display cutout: ${meta.slice(0, 120)}`);
  const envs = (built.match(/env\(safe-area-inset-/g) || []).length;
  note(envs >= 12, `env(safe-area-inset-*) survives minification (${envs} occurrences, expected >=12)`);
  // the regression this guards: minifyCss stripped whitespace around '+', producing calc(14px+env(...)),
  // which browsers drop as invalid — the source looked right while the shipped file had no insets.
  note(/calc\(\d+px \+ env\(safe-area-inset-/.test(built), 'calc() keeps the space before env() (valid calc syntax)');
  note(!/px\+env\(/.test(built), 'no calc(<len>+env(...)) — the invalid minified form is absent');
}

const rect = (r) => `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`;
const inside = (r, w, h, tol = 1) => r.left >= -tol && r.top >= -tol && r.right <= w + tol && r.bottom <= h + tol;
const overlaps = (a, b, tol = 1) => a.left < b.right - tol && b.left < a.right - tol && a.top < b.bottom - tol && b.top < a.bottom - tol;

const seed = () => {
  window.BMQ_SKIP_SPLASH = true;
  try {
    localStorage.setItem('bunnys-math-quest-name', 'M');
    localStorage.setItem('bunnys-math-quest-tutorial-seen', '1');
    localStorage.setItem('bunnys-math-quest-rules-at-startup', '0');
    localStorage.setItem('bunnys-math-quest-hints-enabled', '0');
    localStorage.setItem('bunnys-math-quest-intro-mystery-seen', '1');
    localStorage.setItem('bunnys-math-quest-intro-teleport-seen', '1');
    localStorage.setItem('bunnys-math-quest-last-tutorial-version', '3.1.0');
  } catch (e) { /* private mode — the game degrades gracefully, not this test's concern */ }
};

// board geometry + page-overflow snapshot, all viewport-relative
const measure = () => ({
  iw: window.innerWidth, ih: window.innerHeight,
  scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
  cell: parseFloat(getComputedStyle(document.getElementById('board')).getPropertyValue('--cell')) || 0,
  board: document.getElementById('board').getBoundingClientRect().toJSON(),
  bar: document.getElementById('iconBar').getBoundingClientRect().toJSON(),
  topbar: document.getElementById('topbar').getBoundingClientRect().toJSON(),
  hud: document.getElementById('hud').getBoundingClientRect().toJSON(),
  icons: ['backIcon', 'restartIcon', 'rulesIcon', 'stuckBtn']
    .map((id) => ({ id, r: document.getElementById(id).getBoundingClientRect().toJSON() })),
});

const b = await chromium.launch({ headless: true });
const VIEWPORTS = [
  { name: 'landscape phone (900x600)', width: 900, height: 600, slug: '900x600' },
  { name: 'tablet / free-form (1280x800)', width: 1280, height: 800, slug: '1280x800' },
];

for (const vp of VIEWPORTS) {
  const ctx = await b.newContext({ viewport: { width: vp.width, height: vp.height } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(seed);
  await p.goto(URL);
  console.log(`\n=== ${vp.name} ===`);

  /* ---------- 1) menu ---------- */
  const menu = await p.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('#menuCards .modeCard:not(.hidden)'))
      .map((c) => c.getBoundingClientRect().toJSON());
    return {
      iw: innerWidth, ih: innerHeight,
      scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
      screenRect: document.getElementById('menuScreen').getBoundingClientRect().toJSON(),
      cards,
    };
  });
  note(menu.scrollW <= menu.iw + 1, `menu: no horizontal overflow (scrollW ${menu.scrollW} vs ${menu.iw})`);
  note(menu.screenRect.left >= -1 && menu.screenRect.right <= menu.iw + 1,
    `menu column inside the viewport (${rect(menu.screenRect)})`);
  note(menu.cards.length > 0 && menu.cards.every((c) => c.left >= -1 && c.right <= menu.iw + 1),
    `all ${menu.cards.length} mode cards inside the viewport horizontally`);
  // taller-than-viewport menus are fine — they must SCROLL, not clip. Prove the footer is reachable.
  const menuScroll = await p.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    const v = document.getElementById('versionTag').getBoundingClientRect();
    const reached = v.top >= -1 && v.bottom <= innerHeight + 1;
    window.scrollTo(0, 0);
    return { overflowed: document.documentElement.scrollHeight > innerHeight + 1, reached };
  });
  note(menuScroll.reached, `menu footer reachable by scrolling (page overflows: ${menuScroll.overflowed})`);
  await p.screenshot({ path: path.join(SHOTS, `${vp.slug}-menu.png`) });

  /* ---------- 2) board fits both axes at the small / mid / largest grid ---------- */
  for (const n of [1, 36, 100]) {
    await p.evaluate((k) => loadLevelRef({ mode: 'campaign', n: k }), n);
    const m = await p.evaluate(measure);
    console.log(`  L${n}: cell=${m.cell} board=${rect(m.board)} scroll=${m.scrollW}x${m.scrollH} vp=${m.iw}x${m.ih}`);
    note(m.scrollW <= m.iw + 1, `L${n}: no horizontal overflow (${m.scrollW} vs ${m.iw})`);
    note(m.scrollH <= m.ih + 1, `L${n}: board fits vertically — nothing below the fold (${m.scrollH} vs ${m.ih})`);
    note(inside(m.board, m.iw, m.ih), `L${n}: board fully inside the viewport (${rect(m.board)})`);
    note(Math.abs(m.board.width - m.board.height) <= 1, `L${n}: board is square (${Math.round(m.board.width)}x${Math.round(m.board.height)})`);
    note(m.bar.bottom <= m.board.top + 1, `L${n}: icon bar sits fully ABOVE the board`);
    note(inside(m.bar, m.iw, m.ih), `L${n}: icon bar fully inside the viewport (${rect(m.bar)})`);
    const small = m.icons.filter((i) => i.r.width < 44 || i.r.height < 44);
    note(small.length === 0, `L${n}: all 4 HUD icons are >=44px touch targets${small.length ? ' — small: ' + small.map((i) => i.id).join(', ') : ''}`);
    const offscreen = m.icons.filter((i) => !inside(i.r, m.iw, m.ih));
    note(offscreen.length === 0, `L${n}: all 4 HUD icons on-screen${offscreen.length ? ' — off: ' + offscreen.map((i) => i.id).join(', ') : ''}`);
    // no chrome may sit on top of any other chrome
    const boxes = [['topbar', m.topbar], ['hud', m.hud], ['iconBar', m.bar], ['board', m.board]];
    const clashes = [];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) if (overlaps(boxes[i][1], boxes[j][1])) clashes.push(`${boxes[i][0]}/${boxes[j][0]}`);
    }
    note(clashes.length === 0, `L${n}: no overlapping chrome${clashes.length ? ' — ' + clashes.join(', ') : ''}`);
  }
  await p.screenshot({ path: path.join(SHOTS, `${vp.slug}-board-l100.png`) });

  /* ---------- 3) win overlay ---------- */
  const L = await p.evaluate(() => { const r = { mode: 'campaign', n: 8 }; const lv = getLevel(r); loadLevelRef(r); return lv; });
  for (const mc of bfsPath(L)) {
    await p.evaluate((d) => cqTest.move(d), mc);
    let guard = 0;
    while (await p.evaluate(() => cqTest.quizOpen()) && guard++ < 10) {
      if (await p.evaluate(() => cqTest.quizMode()) === 'intro') await p.evaluate(() => cqTest.introDismiss());
      else await p.evaluate(() => cqTest.quizPickCorrect());
      await p.waitForTimeout(220);
    }
  }
  // #overlay animates opacity+transform (scale .7 -> 1) over 350ms and getBoundingClientRect
  // reports the TRANSFORMED box — measure only once it has settled, or every size reads short.
  await p.waitForTimeout(450);
  const win = await p.evaluate(() => ({
    cls: document.getElementById('overlay').className,
    iw: innerWidth, ih: innerHeight,
    panel: document.getElementById('overlayPanel').getBoundingClientRect().toJSON(),
    bar: document.getElementById('iconBar').getBoundingClientRect().toJSON(),
    btns: Array.from(document.querySelectorAll('#overlayActions .btn'))
      .filter((el) => !el.hidden).map((el) => ({ id: el.id, r: el.getBoundingClientRect().toJSON() })),
  }));
  note(win.cls.includes('win'), 'campaign level 8 played to a win');
  note(inside(win.panel, win.iw, win.ih), `win panel fully inside the viewport (${rect(win.panel)})`);
  note(!overlaps(win.panel, win.bar), 'win panel does not cover the HUD icon bar');
  note(win.btns.length > 0 && win.btns.every((x) => inside(x.r, win.iw, win.ih)),
    `win CTAs on-screen (${win.btns.map((x) => x.id).join(', ')})`);
  note(win.btns.every((x) => x.r.height >= 44), 'win CTAs are >=44px tall');
  await p.screenshot({ path: path.join(SHOTS, `${vp.slug}-overlay-win.png`) });

  /* ---------- 4) lose overlay (synthetic level, 2 moves, goal out of reach) ---------- */
  await p.evaluate(() => cqTest.loadLevel({
    gridSize: 4, startValue: 1, target: 9, maxMoves: 2, quizSeed: 7, specials: [],
    layout: [['S', '.', '.', 'G'], ['.', '.', '.', '.'], ['.', '.', '.', '.'], ['.', '.', '.', '.']],
  }));
  await p.evaluate(() => { cqTest.move('D'); cqTest.move('D'); });
  await p.waitForTimeout(450);   // same 350ms overlay transition as the win case
  const lose = await p.evaluate(() => ({
    cls: document.getElementById('overlay').className,
    iw: innerWidth, ih: innerHeight,
    panel: document.getElementById('overlayPanel').getBoundingClientRect().toJSON(),
    bar: document.getElementById('iconBar').getBoundingClientRect().toJSON(),
    btns: Array.from(document.querySelectorAll('#overlayActions .btn'))
      .filter((el) => !el.hidden).map((el) => ({ id: el.id, r: el.getBoundingClientRect().toJSON() })),
  }));
  note(lose.cls.includes('lose'), 'out-of-moves lose overlay shown');
  note(inside(lose.panel, lose.iw, lose.ih), `lose panel fully inside the viewport (${rect(lose.panel)})`);
  note(!overlaps(lose.panel, lose.bar), 'lose panel does not cover the HUD icon bar');
  note(lose.btns.length > 0 && lose.btns.every((x) => inside(x.r, lose.iw, lose.ih)),
    `lose CTAs on-screen (${lose.btns.map((x) => x.id).join(', ')})`);
  note(lose.btns.every((x) => x.r.height >= 44), 'lose CTAs are >=44px tall');
  await p.screenshot({ path: path.join(SHOTS, `${vp.slug}-overlay-lose.png`) });

  /* ---------- 5) level picker — 100 cards in a short window ---------- */
  await p.evaluate(() => { cqTest.showMenu(); cqTest.openPicker(); });
  const pick = await p.evaluate(() => {
    const el = document.querySelector('#pickerBack .modal');
    const grid = document.getElementById('pickerGrid');
    const r = el.getBoundingClientRect();
    el.scrollTop = 0;
    const first = grid.children[0].getBoundingClientRect().toJSON();
    el.scrollTop = el.scrollHeight;
    const scrolled = el.scrollTop > 0;
    const last = grid.children[grid.children.length - 1].getBoundingClientRect().toJSON();
    return { iw: innerWidth, ih: innerHeight, modal: r.toJSON(), count: grid.children.length, first, last, scrolled, overflowing: el.scrollHeight > el.clientHeight };
  });
  note(pick.count === 100, `picker rendered ${pick.count} level cards`);
  note(inside(pick.modal, pick.iw, pick.ih), `picker modal fully inside the viewport (${rect(pick.modal)})`);
  note(!pick.overflowing || pick.scrolled, `picker scrolls internally when taller than the window (overflowing=${pick.overflowing})`);
  note(inside(pick.last, pick.iw, pick.ih), `level 100 card reachable and on-screen after scrolling (${rect(pick.last)})`);
  await p.screenshot({ path: path.join(SHOTS, `${vp.slug}-picker.png`) });
  await p.evaluate(() => cqTest.closePicker());

  /* ---------- 6) rules & legend overlay ---------- */
  await p.evaluate(() => cqTest.openRules());
  const rules = await p.evaluate(() => {
    const el = document.querySelector('#rulesBack .modal');
    const before = el.scrollTop; el.scrollTop = 99999; const scrolled = el.scrollTop > before; el.scrollTop = 0;
    return { iw: innerWidth, ih: innerHeight, modal: el.getBoundingClientRect().toJSON(), overflowing: el.scrollHeight > el.clientHeight, scrolled };
  });
  note(inside(rules.modal, rules.iw, rules.ih), `rules overlay fully inside the viewport (${rect(rules.modal)})`);
  note(!rules.overflowing || rules.scrolled, `rules overlay scrolls internally when tall (overflowing=${rules.overflowing})`);
  await p.screenshot({ path: path.join(SHOTS, `${vp.slug}-rules.png`) });
  await p.evaluate(() => cqTest.closeRules());

  /* ---------- 7) live rotation: portrait -> this landscape size must re-fit the board ---------- */
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => loadLevelRef({ mode: 'campaign', n: 100 }));
  await p.setViewportSize({ width: vp.width, height: vp.height });
  await p.waitForTimeout(320);   // the resize handler is debounced 150ms
  const rot = await p.evaluate(measure);
  note(rot.scrollH <= rot.ih + 1 && inside(rot.board, rot.iw, rot.ih),
    `board re-fits after a live portrait->landscape rotation (${rect(rot.board)}, scrollH ${rot.scrollH}/${rot.ih})`);

  note(errs.length === 0, `no page errors: ${errs.join('; ')}`);
  await ctx.close();
}

await b.close();
console.log(`\nscreenshots: ${path.relative(REPO, SHOTS)}`);
console.log(`\nLANDSCAPE PROBLEMS: ${problems}`);
process.exit(problems > 0 ? 1 : 0);
