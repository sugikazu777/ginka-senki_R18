# S01 farm v1

- File: `s01-farm-v1.png`
- Date: 2026-11-16
- Method: built-in `image_gen` (not CLI).
- Status: prototype, not formally approved artwork.
- Purpose: terrain-only background, independently overlaid with logical grid, units, HP and UI.
- Reference: user-supplied GUI spec and concept; the concept image itself is not used as game background.
- Lilia: existing `portrait-lilia.png` / `unit-lilia.png`, existing candidate status retained. Other identities are symbols pending dedicated approved assets.

## Final generation prompt

Use case: stylized-concept. Asset type: terrain-only background for a playable Japanese tactical RPG, 16:9 landscape 1672x941 composition. Create a high detail realistic miniature diorama of a peaceful sunlit eastern village farm, golden wheat, rural dirt paths, small old stone barn at far LEFT edge, wooden fences along outer edges, distant forest along TOP edge, cart and hay at far RIGHT. Camera fixed shallow isometric, orthographic, diamond ground plane. IMPORTANT central playable ground from x=300 to 1370 y=130 to 625 must be open and traversable with low grass, packed earth and low stubble ONLY, no rocks, buildings, tall crops, trees or blocking fences inside it. This open ground is a broad diamond with vertices approximately (870,125),(1370,345),(775,620),(290,390). Tall detail confined OUTSIDE that diamond. Bottom third is grassy foreground that will be covered by separate UI. Warm natural daylight, delicate white wildflowers along edges, detailed stone, wood and wheat materials, forest backdrop, exquisite handcrafted diorama rendering. No characters, no people, no wolves, no HUD, no text, no icons, no grid lines, no health bars, no interface decorations. Entire image is ONLY environmental terrain, not a screenshot. Avoid painting anything that looks like user interface.
