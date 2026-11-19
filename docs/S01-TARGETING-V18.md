# S01 targeting and footer layout — 2026-11-17

- Attack/healing target picking covers the body and badge of legal targets. A 22 px retention margin avoids losing focus from small pointer movements. Badge hits take priority over overlapping bodies; canvas coordinates include camera pan and viewport scaling.
- Hover uses canvas pointer events so rebuilding Pixi display objects does not clear the target. Busy, paused and enemy-phase input remains gated.
- Final footer columns at the 1672 px design width: 550 px details, flexible party strip (850 px), 236 px commands, with 10 px gaps. This follows the user's latest reference proportions, superseding the interim 620/196 px layout.
- Portrait and status text have separate horizontal areas. Command icons remain left aligned; all six rows keep equal heights and the compact 370 px menu height.
- Evidence: `battle-pc/evidence/s01-targeting-v18/six-units.png`, viewport screenshots and `layout-results.json`. Build passed; layout checks passed at 1280×720, 1672×941 and 1920×1080.
- Target hover regression is enabled with `S01_CHECK_HOVER=1` in `tests/s01-browser.mjs` and checks badge focus, retention outside the initial hit area, and focus clearing during attack/healing flows.
- Final built-preview regression passed: 32 actions through round 6 victory, 18 attack target selections, one healing-card selection and one interception, with no browser errors. All 25 unit tests passed. Results: `battle-pc/evidence/s01-targeting-v18/play/results.json`.
