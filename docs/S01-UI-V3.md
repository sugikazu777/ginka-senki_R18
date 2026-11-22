# S01 UI reference alignment v3 — 2026-11-17

## Requested presentation
- Six roster faces: matching face scale, head angle and eye line, preserving canonical character identities.
- Larger diamond cells, slightly shorter body proportions, ornamental movement cells, overhead selected marker, protruding detail portrait, compact decorative header and circular menu.
- Foot-cell HP badges and the target-selection improvements from the preceding change remain.

## Implementation
- `battle-pc/assets/images/collections/tactical-battle/ui-v3/portrait-*.png`: six new transparent portraits, built-in imagegen, one canonical character sheet per image. Shared prompt in `PROMPTS.md`; dimensions and alpha metadata in `manifest.json`. Existing images retained.
- `battle-pc/assets/images/collections/tactical-battle/ui-v3/banner.svg`: reusable gold ornamental banner; text remains HTML.
- `battle-pc/src/s01/art.ts`: bind new portraits.
- `battle-pc/src/s01/art.css`: shared roster framing, overflowing detail bust, circular navigation, decorative compact header, selected-command treatment, fitted footer controls.
- `battle-pc/src/s01/renderer.ts`: cells 96×44 → 120×54 (width +25%, height +22.7%), repositioned entire projection to fit the stage. Terrain hit diamonds share projection constants. Mesh presentation slightly enlarges the head region and shortens lower regions continuously; all original right/left animation textures and frame selection retained. No sprite mirroring or weapon hand changes. Four-corner movement ornaments and golden overhead selection marker follow the moving actor.
- `battle-pc/src/s01/main.ts` and `stage01.html`: compact phase/stage labels; no combat-rule changes.

## Validation
`npm test`: 25 passed. Build: `evidence/s01-ui-v3/build.log`.
`tests/s01-ui-v3-browser.mjs`: 6 character panels at 1672×941, 1280×720, 1920×1080, image load and controls in bounds.
`tests/s01-browser.mjs`: movement and undo, foot and list target selection, healing via party card, R2/R3 arrival, interception and victory.
See `battle-pc/evidence/s01-ui-v3/` for results and screenshots.

## Scope
The generated reference is used as visual direction. Character palette follows the canonical sheets (e.g. Serena retains dark hair and violet eyes). Actual stats, join state and action status remain dynamic rather than copying values drawn in the reference. Map body proportions are a continuous rendering adjustment, not replacement animation drawings.

Combat result: ROUND 6 victory, 32 actions, 18 list selections, 1 card heal, 1 interception, zero runtime errors. All 18 layout checks passed. Portrait v3 was subsequently superseded by v4 after the user requested closer matching to the supplied face-angle reference; the remaining UI changes stay in place.
