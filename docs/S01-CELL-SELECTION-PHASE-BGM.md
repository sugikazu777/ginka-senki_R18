# Cell selection and phase music

- Occupied cells take precedence over overlapping body/badge hit areas. The whole diamond selects its occupant on click and highlights on hover. Hover does not select or commit an action.
- Attack/heal modes restrict candidates to valid targets; an ineligible occupied cell does not select another unit behind it. The moved actor's own cell retains the wait-dialog shortcut. Empty cells retain body/badge picking and the existing retention margin.
- Ally BGM: `ginka-kaze-full.mp3` (177.2 s). Enemy BGM: `kusakage-full.mp3` (44.8 s), copied unchanged from the supplied 草影の足音.mp3. SHA256: `1052121c78878bbc225bc09cb36f70ebfe1df1939b4042b43ad5bbf85c0276bf`.
- Phase switches stop the previous source and resume the other track's saved position. Each full recording loops from its end to zero without crossfading. Pause, volume and arrival-scene suspension share the existing AudioContext.
- Validation: 30 occupied-cell hover points, no hover selection, edge click, ally/enemy/ally source switching, direct attack/heal and wait-dialog regression, 25 unit tests and production build. Evidence: `battle-pc/evidence/s01-cell-bgm/`.

## Cell-only selection revision

Map hover and clicks now use only the occupied diamond. Body/badge fallback and retention outside the cell were removed at user request. HP labels are visual-only to prevent their rectangular hit boxes from intercepting neighbouring cells. The bottom cards and target list remain available. Verified cell edges, outside-body and outside-badge points in `tests/s01-cell-only-browser.mjs`.
