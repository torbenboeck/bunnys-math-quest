// ESLint flat config (T-309, series §7) — wired into the merge gate via `npm run lint`
// (scripts/lint.mjs). Ported from bunnys-history-quest, the §7 lint-gate reference impl. Pinned to
// ESLint 8.x (the last major that runs on the Node-16 floor some siblings still record; runs fine on
// the Node-22 pinned here too). Run through `node scripts/lint.mjs`, which prepares the extracted
// engine region and invokes the flat-config engine (FlatESLint) directly.
//
// What this enforces, in the priority order of the global linting rule:
//   1. The project's HARD rule, mechanically: NO nondeterminism inside the DOM-free engine region.
//      Determinism is the headline invariant (CLAUDE.md) — a board must be a pure function of its
//      seed, so the engine may never read the WALL CLOCK or roll a PRNG. The engine lives inside
//      src/index.src.html between the @@ENGINE_START@@/@@ENGINE_END@@ anchors; scripts/lint.mjs
//      extracts it to eslint-tmp/engine.generated.mjs and this config bans the clock/PRNG tokens there.
//
//      NB (math-quest specific): the engine legitimately does DETERMINISTIC date-string arithmetic —
//      `prevUtcDay`/`isValidDay`/`dateSeed` call `Date.parse(<explicit arg>)` and `new Date(<timestamp>)`
//      to turn a GIVEN date string into a day number. Those are pure functions of their argument and
//      never touch the clock, so the ban targets the actual nondeterministic forms — no-arg `new Date()`,
//      `Date.now()`, `Math.random`, `performance.*` — rather than ALL Date access. The UI region (daily
//      date, default seed) reads the clock and is NOT in this slice.
//   2. Real footguns the language misses: unused bindings (no-unused-vars) and promise hygiene across
//      the hand-written Node modules (build, scripts, tests).
//   3. Minimal, high-signal: the eslint:recommended baseline, no style bikeshedding.

import js from '@eslint/js';
import globals from 'globals';
import promise from 'eslint-plugin-promise';

// Determinism ban for the engine region — the actual nondeterministic forms only.
// `new Date()` with ZERO args reads the clock; `new Date(arg)` / `Date.parse(arg)` are deterministic.
const ENGINE_DETERMINISM = [
  {
    selector: "NewExpression[callee.name='Date'][arguments.length=0]",
    message: 'Engine determinism: no-arg new Date() reads the wall clock — the engine must be a pure function of its seed. (new Date(<explicit timestamp>) is fine.)'
  },
  {
    selector: "MemberExpression[object.name='Date'][property.name='now']",
    message: 'Engine determinism: no Date.now() (wall-clock) in the engine region.'
  },
  {
    selector: "MemberExpression[object.name='Math'][property.name='random']",
    message: 'Engine determinism: no Math.random in the engine region — use the seeded RNG (makeRng/detSeed).'
  },
  {
    selector: "MemberExpression[object.name='performance']",
    message: 'Engine determinism: no performance.* (wall-clock) access in the engine region.'
  }
];

const PROMISE_RULES = {
  // Closest non-type-aware coverage for floating promises: a .then() chain must be returned or
  // .catch()-ed (try/finally counts). True unawaited-call detection is type-aware only.
  'promise/catch-or-return': ['error', { allowFinally: true }],
  'promise/no-return-wrap': 'error',
  'promise/param-names': 'error',
  'promise/valid-params': 'error',
  'promise/no-new-statics': 'error'
};

export default [
  {
    // Never lint generated/vendored/asset output. index.html is the obfuscated build artifact;
    // deploy/ is its versioned copy; assets/ (incl. assets/_src authoring) is binary/non-code.
    ignores: [
      'node_modules/**',
      'index.html',
      'deploy/**',
      'assets/**',
      'logs/**',
      'coverage/**',
      '**/*.tmp.mjs'   // scratch (tests/shot-*.tmp.mjs) — gitignored, never linted
    ]
  },

  // eslint:recommended baseline (no-undef, no-unused-vars, no-dupe-keys, no-unreachable,
  // no-async-promise-executor, …) for every linted file.
  js.configs.recommended,

  // Hand-written Node modules: build pipeline, scripts, tests, this config.
  {
    files: ['**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node }
    },
    plugins: { promise },
    rules: {
      ...PROMISE_RULES,
      // Unused bindings are a real footgun; allow an explicit `_`-prefix opt-out.
      'no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_'
      }],
      'no-promise-executor-return': 'error',
      // Empty catch is the best-effort idiom (localStorage / deploy/latest cleanup); allow it.
      'no-empty': ['error', { allowEmptyCatch: true }]
    }
  },

  // E2E/unit tests also contain browser code inside page.evaluate() callbacks
  // (window/document/navigator/localStorage/…). Lint them with browser globals so those are not
  // false no-undef hits; the file itself still runs under Node. The game also exposes a stable
  // test API on `window.*` (kept across obfuscation via `RESERVED` in build.mjs); math-quest's tests
  // reference those bare inside page.evaluate (history-quest qualifies them as `window.*`), so declare
  // them as readonly globals here. Empty catch blocks are the localStorage best-effort idiom.
  {
    files: ['tests/**/*.mjs'],
    languageOptions: {
      globals: {
        ...globals.browser,
        getLevel: 'readonly', loadLevelRef: 'readonly', makeRandomRef: 'readonly', nextRef: 'readonly',
        setLanguage: 'readonly', gameState: 'readonly', progress: 'readonly', isLevelUnlocked: 'readonly',
        showMenu: 'readonly', startMode: 'readonly', cqTest: 'readonly', BMQ_VERSION: 'readonly',
        shouldShowContinue: 'readonly', explainEquation: 'readonly',
        CLUSTERS: 'readonly'   // pixel-cluster probe injected into the page by e2e-mobile
      }
    },
    rules: {
      // Tests legitimately declare block-scoped helper functions inside numbered-test `{ }` blocks.
      'no-inner-declarations': 'off'
    }
  },

  // The extracted engine region (prepared by scripts/lint.mjs). This is the one place the
  // determinism ban applies. no-unused-vars / no-undef are disabled here: the engine's public API is
  // consumed OUTSIDE this slice (the UI region and the test harness's extractEngine()), so its
  // top-level declarations read as unused and its only "free" references resolve in the full
  // document — neither is a real defect in this isolated view. Dead code inside the engine is instead
  // surfaced by the extensive engine unit tests. The determinism ban is this slice's whole job.
  {
    files: ['eslint-tmp/engine.generated.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.es2021 }
    },
    rules: {
      'no-unused-vars': 'off',
      'no-undef': 'off',
      'no-restricted-syntax': ['error', ...ENGINE_DETERMINISM]
    }
  }
];
