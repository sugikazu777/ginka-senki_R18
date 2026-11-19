# S01 v15 generation prompts

Built-in imagegen. Recovered original calls:

```js
// @exec: {"yield_time_ms": 120000, "max_output_tokens": 150}
const chars={
lilia:"Lilia: silver-white long hair, blue eyes, white flower and navy hair ribbon, polished silver armor, light blue skirt/cape panels with gold motifs. One-handed sword in anatomical RIGHT hand, left hand empty. No shield. Flowing silver hair and blue cape panels.",
fiona:"Fiona: warm reddish chestnut long braided hair, white lily and navy ribbon, silver plate armor with gold engraving, rich royal-blue mantle and split skirt. Large ornate blue-silver fleur-de-lis shield carried on anatomical LEFT arm, sword in anatomical RIGHT hand. Shield and cape must be broad readable silhouettes.",
mina:"Mina: short chestnut bob with small braid, green eyes, cream flower hair clip and forest-green ribbons. Ivory and green ranger outfit, short green cape, brown boots, quiver. Bow in anatomical LEFT hand, anatomical RIGHT hand draws string. Preserve short hair. No sword.",
serena:"Serena: canonical very long DARK charcoal hair, violet eyes, gold star hair ornament with blue ribbons, indigo/violet and ivory mage dress with gold filigree, split flowing star-pattern cape. Star-orb staff in anatomical RIGHT hand. Do NOT use the pale-haired mage from battlefield reference.",
elis:"Elis/Eris: pale strawberry-blonde long wavy hair and crown braid, green eyes, white flowers, cream-white healer outfit with sage-green mantle and gold floral embroidery, brown boots. Gold staff with green crystal in anatomical RIGHT hand. Broad soft mantle and long hair silhouette, no shield.",
celia:"Celia/Seria: long dark reddish-brown hair swept back with braid and white flower/red ribbon, mature facial features, silver plate armor, gray-lilac cape panels lined burgundy, burgundy layered skirt. Long sword in anatomical RIGHT hand, anatomical LEFT hand empty. Wide flowing burgundy mantle and hair silhouette."
};store('v15chars',chars);store('v15prompts',{});
const base="Create a production TRANSPARENT PNG sprite sheet, 4 equal columns x 3 equal rows, exactly 12 complete isolated full-body sprites, all same adult female character from reference1, no labels, no grid lines, no ground, no shadows, no effects outside body. Landscape 4:3 canvas, request 2048x1536 or larger. Each sprite centered in its own equal cell, feet at 90% cell height, clear 10% margins, no cropping or crossing cell boundaries. Reference1 is absolute canon for face/hair/outfit/colors/accessory handedness. Reference2 is ONLY target miniature art style and elevated camera angle, not a source for changing design. Render polished hand-painted fantasy tactical miniature, about 5-head proportions, larger readable head, compact limbs, crisp fine dark contour, distinct armor planes, NOT photoreal, NOT baby chibi. Hair and cape fan outward naturally with motion, strongly readable silhouette. Camera elevated 25 degrees, orthographic isometric 3/4. ";
store('v15base',base);
await Promise.all(['lilia','fiona','mina'].map(async id=>{
const prompt=base+chars[id]+" DIRECTION: screen RIGHT. Row1: four distinct looping walk phases facing lower-right 3/4 front-side (left-foot contact, passing, right-foot contact, passing). Row2: four distinct looping walk phases facing upper-right 3/4 REAR, showing back of hair and cape. Row3: upper-right REAR 3/4 battle animation: ready idle stance, windup, weapon strike/release, recovery. Frame row3 col1 is the primary map idle pose: rear-facing with slight visible cheek, flowing cape as battlefield reference. Bow user draws/releases arrow; sword users swing. Keep correct anatomical hand in every frame. No duplicated identical walk frames.";
let prompts=load('v15prompts');prompts[id+'-right']=prompt;store('v15prompts',prompts);
const r=await tools.image_gen__imagegen({prompt,transparent_background:true,referenced_image_paths:[`C:\\Projects\\ginka-senki\\docs\\s01-reference\\characters\\${id}.png`,"C:\\Users\\kazun\\OneDrive\\Desktop\\銀花戦記 舞台1 東の畑決戦.png"]});store('v15-'+id+'-right',r);generatedImage(r);
}));

```

```js
// @exec: {"yield_time_ms": 120000, "max_output_tokens": 120}
await Promise.all(['serena','elis','celia'].map(async id=>{
const prompt=load('v15base')+load('v15chars')[id]+" DIRECTION: screen RIGHT. Row1: four distinct looping walk phases facing lower-right 3/4 front-side (left-foot contact, passing, right-foot contact, passing). Row2: four distinct looping walk phases facing upper-right 3/4 REAR showing back of hair and flowing cape. Row3: upper-right REAR 3/4 attack/casting sequence: ready idle, windup raising weapon/staff, strike or cast extending staff, recovery. Row3col1 is primary map idle with rear-facing broad hair and cape, slight cheek visible. Staff users have tiny crystal glow only, no big effects; sword user swings right-handed sword. Correct anatomical hand in every frame. No repeated identical walk frames.";
let prompts=load('v15prompts');prompts[id+'-right']=prompt;store('v15prompts',prompts);
const r=await tools.image_gen__imagegen({prompt,transparent_background:true,referenced_image_paths:[`C:\\Projects\\ginka-senki\\docs\\s01-reference\\characters\\${id}.png`,"C:\\Users\\kazun\\OneDrive\\Desktop\\銀花戦記 舞台1 東の畑決戦.png"]});store('v15-'+id+'-right',r);generatedImage(r);
}));

```

```js
// @exec: {"yield_time_ms": 120000, "max_output_tokens": 120}
await Promise.all(['lilia','fiona','mina'].map(async id=>{
const prompt=load('v15base')+load('v15chars')[id]+" Reference3 is the approved RIGHT-facing sheet, match its scale and rendering but redraw from the opposite side, NEVER mirror it. DIRECTION screen LEFT. Row1 four looping walk phases toward lower-left, 3/4 front-side. Row2 four looping walk phases toward upper-left, 3/4 REAR. Row3 upper-left REAR battle sequence: idle ready, windup, strike/release, recovery. Primary idle row3col1 shows back of flowing hair and cape. Anatomical RIGHT stays RIGHT, LEFT stays LEFT: viewpoint changes which hand is visible. Fiona shield LEFT arm must now present the outer shield differently, sword RIGHT; Mina bow LEFT and drawing RIGHT. Preserve hair ornament on canonical side, do not mirror asymmetric outfit. Clear alternating leg contacts and passing poses. No effects.";
let prompts=load('v15prompts');prompts[id+'-left']=prompt;store('v15prompts',prompts);
const r=await tools.image_gen__imagegen({prompt,transparent_background:true,referenced_image_paths:[`C:\\Projects\\ginka-senki\\docs\\s01-reference\\characters\\${id}.png`,"C:\\Users\\kazun\\OneDrive\\Desktop\\銀花戦記 舞台1 東の畑決戦.png",load('v15-'+id+'-right').output_hint.match(/as (C:\\.*?\.png) by default/)[1]]});store('v15-'+id+'-left',r);generatedImage(r);
}));

```

## Continuation and corrections

### celia-right
Create a production transparent sprite sheet, exactly 4 equal columns by 3 equal rows, 12 isolated full-body poses. Same adult woman, polished hand-painted fantasy tactical miniature ~5 head proportions, elevated 25 degree orthographic camera. No grid, labels, scenery, shadows, or external effects. Each complete figure within cell with margins, feet at same 90% height. Reference1 is canonical character, reference2 existing right-facing sheet for style. Retain face, hair, colors, outfit, flowing broad cape silhouette. EDIT reference2 to correct ONLY erroneous bottom row weapon and poses. Celia is a SWORD knight, never a mage. Replace staff in ALL FOUR bottom-row cells with canonical long steel sword in anatomical RIGHT hand: rear upper-right idle sword ready, sword windup overhead, sword slash/thrust extended toward right, recovery sword lowered. No staff, no orb, no magic. Preserve upper 8 walk poses and all face/hair/armor/burgundy gray cape design. Bottom sword must fit within each cell.

### celia-left
Create a production transparent sprite sheet, exactly 4 equal columns by 3 equal rows, 12 isolated full-body poses. Same adult woman, polished hand-painted fantasy tactical miniature ~5 head proportions, elevated 25 degree orthographic camera. No grid, labels, scenery, shadows, or external effects. Each complete figure within cell with margins, feet at same 90% height. Reference1 is canonical character, reference2 existing right-facing sheet for style. Retain face, hair, colors, outfit, flowing broad cape silhouette. Celia: redraw all 12 poses facing screen LEFT, opposite viewpoint to reference2, never simply mirror. Adult knight, long dark reddish hair, white flower red ribbon, silver plate armor, gray lilac cape lined burgundy. Long steel SWORD in anatomical RIGHT hand, left empty. Row1 front-left walking 4 phases; row2 rear upper-left walking 4 phases; row3 rear upper-left sword idle, overhead windup, sword slash extension, recovery. No staff, orb, magic, or shield.

### serena-left
Create a production transparent sprite sheet, exactly 4 equal columns by 3 equal rows, 12 isolated full-body poses. Same adult woman, polished hand-painted fantasy tactical miniature ~5 head proportions, elevated 25 degree orthographic camera. No grid, labels, scenery, shadows, or external effects. Each complete figure within cell with margins, feet at same 90% height. Reference1 is canonical character, reference2 existing right-facing sheet for style. Retain face, hair, colors, outfit, flowing broad cape silhouette. Redraw from opposite side, screen LEFT. Never mirror: staff anatomical RIGHT hand, canonical star ornament side. Very long charcoal hair, purple eyes, indigo ivory mage outfit, broad star-pattern cape. Row1 four front-left walk phases, row2 four REAR upper-left walk phases, row3 rear-left idle, staff windup, cast extension, recovery. Alternating stepping legs.

### serena-alpha
Remove white background from this 4x3 sprite sheet. True transparent alpha PNG cutouts, preserve ALL twelve poses, exact coordinates and size, colors, facial features, staff, hair, clothing and fine details. Remove background between hair strands too. No white backdrop, no checkerboard painted in image, no additional effects. Do not redraw or rearrange sprites.

### elis-left
Create a production transparent sprite sheet, exactly 4 equal columns by 3 equal rows, 12 isolated full-body poses. Same adult woman, polished hand-painted fantasy tactical miniature ~5 head proportions, elevated 25 degree orthographic camera. No grid, labels, scenery, shadows, or external effects. Each complete figure within cell with margins, feet at same 90% height. Reference1 is canonical character, reference2 existing right-facing sheet for style. Retain face, hair, colors, outfit, flowing broad cape silhouette. Redraw opposite side facing screen LEFT, not mirrored. Gold green-crystal staff anatomical RIGHT hand, pale strawberry blonde wavy long hair, sage mantle and white ivory healer dress. Row1 four front-left walk phases, row2 four rear upper-left walk phases, row3 rear-left idle, staff raise windup, cast extension, recovery. Alternating legs.