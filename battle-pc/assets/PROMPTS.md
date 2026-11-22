# Image generation prompts — 2026-10-18

Mode: built-in `image_gen`. The reference screenshot is used only as a style/layout reference; the original P05.4 Lilia image is the identity reference. These are implementation candidates, not newly approved character masters. Original PNG outputs are retained beside derived crops.

## bridge-garden.png

Use case: stylized-concept. Create a premium Japanese fantasy tactical RPG environment background only, landscape 19:9, 1900x900 or similar. Reference is the attached battle screenshot: match its exquisite detailed sunlit limestone ruins, abundant small white yellow pink flowers, clear turquoise stream, alpine distant castle and mountains, painterly 2.5D isometric diorama. NO CHARACTERS, NO HUD, NO TEXT, NO HP, NO GRID, NO MARKERS. Playable central area is a large clean continuous grassy limestone terrace, diamond shaped in fixed isometric 2:1 projection, surrounded with flowers at edges and low stone retaining walls. A narrow stream crosses from upper left to lower right through the middle, a WIDE flat stone bridge crosses that stream in the center, connecting the lower left grassy terrace to the upper right grassy terrace. Bridge must be broad enough for two characters side by side, flush with terraces. Terraces gently step upwards at far back right. Keep large open grassy walkable ground taking 75 percent of screen and margin for HUD at left and right. Distant towers and mountains occupy top 15 percent. Foreground flowers frame lower edge. Camera slightly elevated, entire battlefield readable. Rich natural material detail, vibrant teal water, soft luminous afternoon, elegant cohesive world, crisp terrain. This image is terrain layer only; all units, grids and HUD will be rendered independently in code.

## units-atlas.png

Use case: identity-preserve / stylized-concept. Asset: transparent PNG character sprite atlas for Japanese fantasy 2.5D tactical RPG. Exactly 8 full-body characters, arranged in a STRICT 4 columns by 2 rows equal-cell grid. Each cell is 384x512 approximately; every character fully contained with generous transparent padding and feet at same baseline. No text, no scenery, no ground, no shadow, truly transparent background. Same beautiful detailed anime illustration / refined slightly chibi 4-head-tall tactical game style for all. Camera front three-quarter slightly looking down, standing ready, entire weapons in frame. Upper row left to right: 1 Lilia, EXACT reference identity: long silver-lavender hair, pale blue eyes, intricate silver breastplate, navy and white short skirt, blue cape, thigh-high black boots, silver sword. Preserve reference face and costume. 2 Celes beautiful blonde female knight, white cape, pale blue silver armor, gold accents, sword and elegant blue shield. 3 Fiona beautiful green-haired female archer in forest green cape and sage tunic dress, brown boots, wooden longbow. 4 Mireille beautiful purple-haired female mage, navy-violet broad witch hat, blue-violet robes and gold trim, crystal staff. Lower row left to right: 5 enemy male sword soldier with closed dark steel helmet, black and burgundy armor, sword and shield; 6 enemy male hooded archer in brown cloak and black armor with bow; 7 enemy heavy male knight in ornate black and red steel armor with lance and shield; 8 gentle female emissary in ivory and rose traveling dress holding a flower staff. Cohesive high-end handpainted fantasy game sprites. Crisp silhouette, exquisite faces, long flowing hair, bright polished metal. Exactly 4x2 separated equal cells. No overlapping characters, no extraneous portraits or props.

Input reference: `assets/images/collections/bridge-battle/lilia.png`. `transparent_background: true`.

## ornaments-atlas.png

Use case: stylized-concept. Transparent PNG GAME UI AND VFX ATLAS, exact 2x2 grid with wide transparent padding between four isolated objects. Upper left: elegant thin horizontal rectangular dark navy blue fantasy chapter title plate with elaborate delicate antique gold silver flower filigree only around edges, empty navy center with no letters, ratio 3:1. Upper right: small elegant silver-white five-petaled flower crest with gold leaf flourishes, no text. Lower left: luminous curved ivory and cyan sword slash with sparkling silver flower petals, translucent glow, isolated VFX. Lower right: magical pale blue gold glowing concentric impact ring with little stars and flower petals, isolated VFX. Premium refined Japanese fantasy game ornamental art, matches polished anime RPG silver floral knight theme. No text, no characters, no backdrop, actual transparent alpha. All four objects fully contained in their own equal quadrant with at least 40px outer padding.

`transparent_background: true`. Output object spacing was not an exact equal grid; the measured non-overlapping crop rectangles are recorded in `manifest.json`.


## 第1章ADV（2026-11-16）

背景4点・6人36差分。組込imagegenの全プロンプトは [ch01-adv/PROMPTS.md](ch01-adv/PROMPTS.md)、原本ハッシュと出力対応は [ch01-adv/manifest.json](ch01-adv/manifest.json)。設定画を正本とする派生素材。


## ADV高精細立ち絵 v2（2026-11-17）

[全生成プロンプト](ch01-adv-hd-v2/PROMPTS.md)。原画18枚、人物36差分。顔以外は同一のベース立ち絵を使用。
