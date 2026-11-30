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


## リリアの夜イベント「銀の肩書きを脱ぐ夜」

対象は台本（[lilia-night-02.json](../src/adv/night/lilia-night-02.json)）と[試遊版の画面定義](../src/adv/night/spatial-preview.html)。以下の英文は生成呼び出しに渡した原文。参照画像は入力順に記載した。旧版と採用版が同名のカットには、当時の入力を別名で収録した。

### 生成時の私服設定画

今後の画像・動画生成には、[リリア私服三面図.png（1,672 × 941）](https://github.com/sugikazu777/ginka-senki_R18/blob/03e5576a60b64bbc658fb6f6a441b741a4d2fb24/asset/%E5%8B%95%E7%94%BB%E5%83%8F%E7%94%9F%E6%88%90%E7%94%A8%E4%B8%89%E9%9D%A2%E5%9B%B3/%E3%83%AA%E3%83%AA%E3%82%A2%E7%A7%81%E6%9C%8D%E4%B8%89%E9%9D%A2%E5%9B%B3.png) を参照する。ローカルの格納先は `C:\Projects\ginka-senki\asset\動画像生成用三面図\リリア私服三面図.png`。

この夜イベントの制作時に指定したファイル名は `lilia_sheet_plain_v2_grok.jpg`。下記の各カットには、当時読み込んだ[私服設定画のプレビュー（1,280 × 720）](../../docs/lilia-night-generation-inputs/civilian-sheet-session.jpg) を入力順に記録している。

#### 冒頭ポートレートの元になった私服立ち絵

採用素材　[lilia-private-room-standing.webp](images/characters/lilia/standing/lilia-private-room-standing.webp)

参照画像（入力順）

1. [civilian-sheet-session.jpg](../../docs/lilia-night-generation-inputs/civilian-sheet-session.jpg)

生成プロンプト原文

> Create a single transparent full-body standing ADV illustration of Lilia in the reference's civilian outfit, same adult woman in the same semi-realistic painted Japanese fantasy illustration style. Strictly match her face, silver-lavender hair, braided crown, long waves, white flower and blue hair ribbon, ivory long-sleeve high-neck ruffled blouse and narrow navy neck bow, blue embroidered pleated skirt at the exact reference length, belt and brown ankle boots. One natural welcoming conversation pose: relaxed weight on one leg, shoulders turned slightly toward screen left as she looks gently toward a guest near the camera, hands loosely resting together in front of her waist, soft modest smile. Subtle warm lamp light from camera left, cool silver rim on hair. Keep full head to both boot soles in frame. Transparent background, no scene, no furniture, no shadow plate, no text, no reference layout. Portrait orientation.

#### 040　磨いた籠手

採用素材　[lilia-night-gauntlet.webp](images/events/lilia-night-02/lilia-night-gauntlet.webp)

参照画像（入力順）

1. [lilia-night-tea.png](images/events/lilia-night-02/lilia-night-tea.png)
2. [lilia-room-night.webp](images/events/lilia-night-02/lilia-room-night.webp)
3. [civilian-sheet-session.jpg](../../docs/lilia-night-generation-inputs/civilian-sheet-session.jpg)

生成プロンプト原文

> Generate exactly one widescreen 16:9 illustration for a fantasy Japanese visual novel in the style of references, matching the same timber inn room after rain, amber oil lamp to left, blue night through window. Original painted semi-realistic fantasy illustration. No text, no UI, no borders. Full bleed cinematic still. The bottom 30 percent will be covered by dialogue, so keep narratively important details above it. Cut 040. Close-up insert of a polished empty silver knight's articulated gauntlet laid on a folded cloth on the wooden desk in this room. Lilia's ungloved fingertips gently skim its back; her other hand holds her ivory ruffled cuff back. Show the repaired small clasp. Two matching simple tea cups softly out of focus behind, lamplight reflected on polished silver. Hands and gauntlet center of frame at 42% height. Crop out faces.

#### 240・350　リリアが視線を上げる

採用素材　[lilia-night-look.webp](images/events/lilia-night-02/lilia-night-look.webp)

参照画像（入力順）

1. [lilia-night-tea.png](images/events/lilia-night-02/lilia-night-tea.png)
2. [lilia-room-night.webp](images/events/lilia-night-02/lilia-room-night.webp)
3. [civilian-sheet-session.jpg](../../docs/lilia-night-generation-inputs/civilian-sheet-session.jpg)

生成プロンプト原文

> Generate exactly one widescreen 16:9 illustration for a fantasy Japanese visual novel in the style of references, matching the same timber inn room after rain, amber oil lamp to left, blue night through window. Original painted semi-realistic fantasy illustration. No text, no UI, no borders. Full bleed cinematic still. The bottom 30 percent will be covered by dialogue, so keep narratively important details above it. Cut 240. New close-up event illustration from across the tea table as Lilia, the same silver-haired adult woman with the flower and navy ribbon, lifts her gaze upon hearing her name. Eyes open a little with surprise, a little warmth in cheeks, lips barely part as if just about to smile. Natural restrained acting. Intimate eye-level composition, face centered just above middle, include shoulders and blouse bow. Keep the specific amber lamp, chiaroscuro, silver hair and wooden inn room from the tea reference.

#### 290　手を重ねる

採用素材　[lilia-night-hands.webp](images/events/lilia-night-02/lilia-night-hands.webp)

参照画像（入力順）

1. [lilia-night-tea.png](images/events/lilia-night-02/lilia-night-tea.png)
2. [lilia-room-night.webp](images/events/lilia-night-02/lilia-room-night.webp)
3. [civilian-sheet-session.jpg](../../docs/lilia-night-generation-inputs/civilian-sheet-session.jpg)

生成プロンプト原文

> Generate exactly one widescreen 16:9 illustration for a fantasy Japanese visual novel in the style of references, matching the same timber inn room after rain, amber oil lamp to left, blue night through window. Original painted semi-realistic fantasy illustration. No text, no UI, no borders. Full bleed cinematic still. The bottom 30 percent will be covered by dialogue, so keep narratively important details above it. Cut 290. A quiet close-up of two hands at the near corner of a wooden tea table. The adult young woman, Lilia, in the same ivory ruffled long sleeve has moved beside a seated adult attendant; from camera left she softly rests her fingertips on the back of his relaxed hand on the table, he wears a plain dark long sleeve. Exactly two hands in frame, anatomically clear, both enter from near side, delicate tentative contact not gripping. Empty familiar wooden chair visible beyond the opposite edge of table. Place touched hands near center at 40 percent image height, two simple teacups beside them. Communicate the move from the far chair to his side. Frame hands and chair only, no faces.

#### 370　キス・採用V2

採用素材　[lilia-night-kiss.png](images/events/lilia-night-02/lilia-night-kiss.png)

参照画像（入力順）

1. [kiss-delivery.png](../../docs/lilia-night-generation-inputs/kiss-delivery.png)
2. [lilia-private-room-standing.webp](images/characters/lilia/standing/lilia-private-room-standing.webp)

生成プロンプト原文

> Edit the first widescreen visual novel still, referencing the second image as authoritative for adult Lilia's facial identity. Same exact close-up pose, closed eyes leaning towards a gentle first kiss, camera, costume, hair, earrings, lighting, room and composition. Redraw the face with the portrait's recognizable natural mouth width and fine cupid's bow, softly structured nose and cheekbones and soft eyelids. Change the circular pursed O mouth to gently touching, nearly relaxed lips subtly inclined forward, barely perceptible asymmetry and tender resolve. No teeth. Replace bright cheek stripes with a subtle warm blush that follows cheek volume. Subtle painterly half-tones as in second image. Convey Lilia's reserved affection with her recognizable features. No second person, text or UI. Preserve the original beautiful silver hair, white flower and blue ribbon.

#### 530　着座・最初の描き直し

参照画像（入力順）

1. [bedtalk-delivery.png](../../docs/lilia-night-generation-inputs/bedtalk-delivery.png)
2. [lilia-night-look.webp](images/events/lilia-night-02/lilia-night-look.webp)
3. [lilia-night-tea.png](images/events/lilia-night-02/lilia-night-tea.png)

生成プロンプト原文

> Art-directed redraw of the FIRST picture as an alternate game illustration. Image 1 is the locked blocking and acting reference. Image 2 is the PRIMARY artist/style/identity reference. Image 3 documents the set. Create one full-bleed 16:9 landscape fantasy visual novel CG looking like the immediate continuation of image 2 by the same illustrator: delicate painterly semi-real anime, detailed fine silver-lavender hair, distinct soft eyelids, subtle natural blush, authentic cloth folds, warm lamplight from the left and blue window glow. Precisely preserve from #1 her sitting pose, head inclination and vulnerable downcast expression (slightly lowered chin and eyes), right hand resting lightly at navy neck ribbon, left hand on lap, same knees and feet, same camera framing and same furnishings and respective placement. She is fully dressed and quietly gathering courage to talk. Draw Lilia unmistakably like #2: same face and apparent adult age, hair braided across crown, flower, ribbon, earrings, ivory high-collar blouse, embroidered blue skirt and brown boots. Replace image 1's plasticky 3D face, heavy cheek redness and smooth dull hair with #2's delicate facial modeling, softer warm/cool shadows and intricate brushwork. Keep the warm wooden room and chiaroscuro cohesive with #2. Keep face and right hand well above lower dialogue UI area. No UI, lettering, borders or collage.

#### 着座・顔立ちを調整した中間案

参照画像（入力順）

1. [bedtalk-redraw.png](../../docs/lilia-night-generation-inputs/bedtalk-redraw.png)
2. [lilia-private-room-standing.webp](images/characters/lilia/standing/lilia-private-room-standing.webp)

生成プロンプト原文

> Precision edit image 1, the entire landscape bedroom CG. Pixel-register output to original wide framing, scale and head location. Change ONLY the facial features of seated adult Lilia, using the second portrait as her canonical identity. Keep first image's EXACT bowed head angle, downcast lowered eyelids, quiet pensive expression, lips gently at rest. Match portrait's delicate softly modeled nose bridge and tip, natural eyelid thickness, cheeks and shaped lips, finer semi-realistic painterly anatomical volume instead of simplified anime. Adapt features to foreshortening and lamplight. No direct gaze, no smile change. Keep identical head and hair silhouette, bangs, clothes, hands, pose, room and light. Full original wide scene.

#### 着座・頭身を調整したV2

参照画像（入力順）

1. [bedtalk-user-reference.png](../../docs/lilia-night-generation-inputs/bedtalk-user-reference.png)
2. [lilia-private-room-standing.webp](images/characters/lilia/standing/lilia-private-room-standing.webp)

生成プロンプト原文

> Edit first image, the wide bedroom shot of adult Lilia sitting on the bed. Ref 2 shows her full-body canonical anatomy; match head size relative to shoulders, hands, and body. Local edit only: reduce head incl. skull, hair cap, face, braid and ornaments uniformly to around 90% of current linear width and height, about the attachment at the upper neck. Restore room visible around smaller head; blend long falling hair into its existing strands. Keep her same gentle face, head bow, downcast eyes, body, natural neck length, hands, pose, exact shoulder and foot positions, scale of body, framing, bed, lamps, props and colors. Pixel-aligned rest of scene. No zoom/cropping or changing camera. Single landscape edited still.

#### 530　着座・採用V3

採用素材　[lilia-night-bedtalk.png](images/events/lilia-night-02/lilia-night-bedtalk.png)

参照画像（入力順）

1. [bedtalk-proportions-v2.png](../../docs/lilia-night-generation-inputs/bedtalk-proportions-v2.png)
2. [lilia-private-room-standing.webp](images/characters/lilia/standing/lilia-private-room-standing.webp)

生成プロンプト原文

> Local revision of first landscape CG. Keep exactly the same locked wide camera, same full body seated woman, same gentle downcast face and hand at her ribbon, identical bedroom lighting, painted props, costume details. Two tailoring/proportional changes only: enlarge her entire head and its hair cap/ornament very subtly by about 4-5% about the upper neck; keep her shoulders torso and pose fixed. Tailor the navy skirt slightly shorter: bring its continuous bottom hem back toward the hips by about 3 cm on the lap including sides, adapting the second image's private outfit skirt length and pleats to seated posture. Keep clean drape, fine golden floral embroidery and double trim along the revised hem. Maintain original framing, natural anatomy, clothing coverage and illustration style. Use image 2 as costume reference only. Output single entire wide CG.

#### 620　白いシーツに広がる銀髪

採用素材　[lilia-night-silver-hair.webp](images/events/lilia-night-02/lilia-night-silver-hair.webp)

参照画像（入力順）

1. [lilia-night-bedtalk.png](images/events/lilia-night-02/lilia-night-bedtalk.png)

生成プロンプト原文

> Create the next cinematic 16:9 event still in this visual novel, same adult Lilia, same softly rendered delicate face and outfit, painterly detail. She has just gently lain back, fully dressed in the same buttoned ivory high collar blouse, tied navy neck bow, blue skirt. From above at a gentle diagonal, medium close shot of her head and shoulders resting on ivory linen pillow. Long silvery lavender hair fans softly over the white fabric like a pool of fine strands, a few still settling. Her crown braid, white blossom and blue ribbon remain attached on her left. Her eyes half open with quiet trust, soft calm mouth. Her face sits near 50% horizontal and 33% vertical so visible in narrow center crop. Amber lamplight from the left, delicate cool night rim from window. Room and wood only hinted around edges. Lower portion quiet for game dialogue overlay. Single woman, no writing or UI. Emotional focus is the silver hair settling onto white linen.

### 支給素材・派生表示

以下は、受領・差し替え・表示方法まで確認できたカット。生成時の原文と入力画像は確認できていない。リンクは組み込み素材、または埋め込み先を指す。

| 場面 | 素材 | 由来・表示方法 |
|---|---|---|
| 010・070・1120　宿の部屋 | [lilia-room-night.webp](images/events/lilia-night-02/lilia-room-night.webp) | 納品ZIPに同名素材あり。籠手・視線・手元の生成にも使用。 |
| 110　お茶 | [lilia-night-tea.png](images/events/lilia-night-02/lilia-night-tea.png) | 納品ZIPに同名素材あり。生成時の画風・室内の参照にも使用。 |
| 衣装差分 | [lilia-night-undress.png](images/events/lilia-night-02/lilia-night-undress.png) | 納品ZIPに同名素材あり。現行台本の画像切替指定には登場しない。 |
| 690　ベッドのカット | [lilia-night-topless.png](images/events/lilia-night-02/lilia-night-topless.png) | 後から支給された qwen_laid_topless.png で差し替え。 |
| 790　次のカット | [lilia-night-touch.png](images/events/lilia-night-02/lilia-night-touch.png) | 支給差し替えの記録は qwen_laid_mpose_averted.png。 |
| 870　イベントCG | [lilia-night-cg01.png](images/events/lilia-night-02/lilia-night-cg01.png) | 納品ZIPに同名素材あり。 |
| 1040　最後のCG | [lilia-night-after.png](images/events/lilia-night-02/lilia-night-after.png) | 支給された lilia-night-after (1).png を採用。 |
| 880から動画開始まで | [beforeMovie](../src/adv/night/spatial-preview.html) | 支給された qwen_laid_joined_close (1).png を試遊版に埋め込み。 |
| 動画後の1010〜1030 | [movieEnd](../src/adv/night/spatial-preview.html) | 採用動画の最終状態を静止画として表示。 |
