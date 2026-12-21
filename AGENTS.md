# AGENTS.md

Guidance for coding agents working in this repository.

## Overview

`test-superagent` is a small, dependency-free static web project. Its only feature is a browser
Snake game under `snake/`, with DOM-free game logic covered by `node:test` unit tests. There is no
`package.json`, no build step, no bundler, no TypeScript, and no CI configuration. Player-facing
usage (controls, scoring) lives in [`README.md`](README.md); do not duplicate it here.

## Directory structure

| Path | Role |
| --- | --- |
| `README.md` | Player-facing docs (Chinese): how to open the game and run tests. |
| `snake/index.html` | Entry page. Loads `style.css`, then classic scripts `snake.js` and `main.js` with relative paths; owns the DOM ids (`#board`, `#score`, `#best`, `#overlay`, `#overlay-title`, `#overlay-text`, `#pause`, `#restart`). |
| `snake/snake.js` | Pure game logic (`SnakeGame`, `DIRECTIONS`, `COLS`, `ROWS`). No DOM access. IIFE that exports via `module.exports` (Node) and `window.SnakeGameApi` (browser). |
| `snake/main.js` | Browser-only glue: canvas rendering, `requestAnimationFrame` loop, keyboard/pointer input, UI sync, high score in `localStorage` (`snake-best-score`). Reads `window.SnakeGameApi`; exposes the live instance as `window.snakeGame` for debugging/automation. |
| `snake/style.css` | Dark-theme styles; theme colors are custom properties in `:root`. The ready overlay variant keys off `body[data-status="ready"]`. |
| `snake/snake.test.mjs` | Tests for `snake.js` plus a guard asserting that `index.html` references the expected asset files. |

## Commands

- **Play:** open `snake/index.html` directly in a browser. Nothing needs to be installed or built.
- **Test:** `node --test snake/snake.test.mjs` (run from the repository root). No `npm install` is
  needed or possible.
- **Lint / format / build:** none are configured. Do not introduce tooling unless the task asks for
  it.

## Code style and conventions

- **Language:** prose docs, comments, user-visible UI strings, and test names are Chinese. Keep new
  ones in Chinese to match.
- **Code style:** plain ES2020-ish JavaScript for browsers and Node; 2-space indent, single quotes,
  semicolons, trailing commas in multiline literals/arguments, and arrow functions for callbacks.
- **Keep logic testable:** game rules belong in `snake.js` as `SnakeGame` methods and must stay
  free of DOM/browser APIs so `node:test` can `require('./snake.js')` (the test uses
  `createRequire`). Browser wiring (DOM queries, canvas, events, storage) belongs in `main.js`.
  Re-export anything new from the shared `api` object.
- **Determinism in tests:** construct `new SnakeGame({ rng: () => 0 })` (or another stub) instead of
  stubbing `Math.random`; set up board states by assigning `game.snake`, `game.food`,
  `game.direction`, and `game.status` directly, as existing tests do.
- **Tests:** use `node:test` and `node:assert/strict`. Add or update a test in
  `snake/snake.test.mjs` for every game-logic change. If you add, rename, or remove files loaded by
  `snake/index.html`, update the final asset-guard test in the same file.
- **Script loading:** `index.html` loads `snake.js` and `main.js` as classic `<script>` tags (not ES
  modules) so the page works when opened from the filesystem. Preserve that global-script style.
- **Git and PRs:** commit messages follow Conventional Commits in English (for example
  `feat: ...`, `docs: ...`), and pull request titles/descriptions are written in English.
