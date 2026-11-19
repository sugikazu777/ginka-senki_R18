# Portraits v4 — user reference angles

Built-in imagegen. Adopted assets for tactical roster and detail panel. Previous v3 kept for comparison.

Primary reference: docs/s01-reference/ui-portrait-target-20261117.png. Identity references: docs/s01-reference/characters/*.png.

## Shared prompt

Use case: identity-preserve. Production asset for existing tactical RPG. Image 1 is THE PRIMARY requested appearance/pose reference: a UI with six small portrait cards, left to right Lilia, Fiona, Mina, Serena, Eris, Celia. Image 2 is the canonical costume and hair reference for ONLY the requested character. Make ONE isolated transparent chest-up portrait, reconstructing the requested card in image 1 at high resolution. Very important: closely match that specific card's face shape, delicate narrow chin, eye shape and spacing, small nose, mouth/expression, naturally tilted head, three-quarter viewing angle and rotated shoulders. Do NOT straighten the head, do NOT make a front-on symmetrical face, do NOT homogenize all six faces. Match the illustrated elegant JRPG aesthetic of IMAGE 1, not photoreal beauty portrait. Preserve identity, hairstyle, hair color and armor/clothes from canonical image 2. Reproduce image 1 pose and expression as closely as possible, retaining natural asymmetric shoulder framing. Square 1024x1024 canvas, crown near top with 3% clear margin, eyes near 40% height, chin near 65%, upper chest and shoulders at bottom, centered face; suitable for crop to a vertical roster card. No text, UI frame, label, weapons, extra faces or scenery. True alpha transparent background. Full crown and ornaments intact.

## Character prompts

lilia: Lilia: first card AND large left bust. Faithfully reconstruct the large left bust's face and shoulder angle, soft parted lips, blue eyes, silver hair and blue ribbon.

fiona: Fiona: second card. The head is delicately inclined, warm gentle gaze, face turned toward viewer left over the silver shoulder pauldron, rose-brown hair and white flower.

mina: Mina: third card. Bright open-mouth cheerful smile exactly as shown, green eyes, short brown bob and green mantle, tilted friendly face.

serena: Serena: fourth card's face angle and delicate expression; canonical image 2 DARK charcoal hair and VIOLET eyes must remain, navy and gold star costume. Do not recolor hair silver from the style reference.

elis: Eris: fifth card. Soft slightly parted mouth, tilted gentle face, pale blonde braided hair, green eyes, white flowers and sage healing robe.

celia: Celia: sixth card. Confident subtle smile, mature elegant narrow face, auburn long hair swept back, burgundy ribbon and silver-burgundy armor.

## Serena mouth correction

Precise portrait edit. Image 1 is the edit target, Serena's transparent portrait. Image 2 is the user's desired face reference; Serena is the FOURTH small portrait from the left in the roster. Change ONLY the mouth and the immediately surrounding expression in image 1: remove the wide open laughing smile. Give her the fourth card's calm, reserved, delicate nearly closed lips, with only the tiniest natural parting. No visible teeth, no open dark mouth, no cheerful grin. Preserve ALL other pixels and features as closely as possible: same tilted head, gaze, facial structure, dark hair, purple eyes, navy gold clothing, pose, crown, framing, alpha transparency. Output one transparent PNG in same dimensions.
