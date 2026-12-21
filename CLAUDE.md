# Loopline: working notes

- **Version number:** every update bumps `APP_VERSION` in `js/constants.js` (1.0 → 1.1 → 1.2 …; a big change can go
  to 2.0), renames `CACHE` in `sw.js` to match (`loopline-v1.1`), and adds a `docs/CHANGELOG.md` entry. Settings shows it.
- Rule changes that affect simulation (refill, loops, scoring of objectives) bump `CAL_VERSION` and need
  `node sim/precompute.mjs levels` and `node sim/balance.mjs`.
- Tests: `node --test tests/*.test.mjs`. Deploy: push to `main` (GitHub Pages).
