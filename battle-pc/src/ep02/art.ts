import forest from '../../assets/images/backgrounds/forest/hollow.webp?url';
import porch from '../../assets/images/backgrounds/silver-fawn-inn/porch.webp?url';
import morning from '../../assets/audio/music/inn/breakfast-yue2-full/song.mp3?url';
import evening from '../../assets/audio/music/inn/dinner-yue2-full/song.mp3?url';
import tense from '../../assets/audio/music/battle/kusakage-full.mp3?url';
import street from '../../assets/images/collections/chapter-finale/dialogue/bg-street.webp?url';
import sunset from '../../assets/images/backgrounds/berna/road-evening.webp?url';
export { forest, porch, morning, evening, tense, street, sunset };
const images: Record<string,string> = {
  'basket': new URL('../../assets/images/props/field/herb-basket.webp', import.meta.url).href,
  'biscuits': new URL('../../assets/images/props/dining/biscuits.webp', import.meta.url).href,
  'branches': new URL('../../assets/images/props/field/branches.webp', import.meta.url).href,
  'chair': new URL('../../assets/images/props/dining/chair.webp', import.meta.url).href,
  'cup': new URL('../../assets/images/props/dining/cup.webp', import.meta.url).href,
  'eaves': new URL('../../assets/images/backgrounds/silver-fawn-inn/eaves.webp', import.meta.url).href,
  'elder': new URL('../../assets/images/creatures/forest-animals/forest-animal-parent.webp', import.meta.url).href,
  'elis-gather': new URL('../../assets/images/characters/elis/actions/elis-gather.webp', import.meta.url).href,
  'elis-seated': new URL('../../assets/images/characters/elis/actions/elis-seated.webp', import.meta.url).href,
  'forest-edge': new URL('../../assets/images/backgrounds/forest/forest-edge.webp', import.meta.url).href,
  'hollow': new URL('../../assets/images/backgrounds/forest/hollow.webp', import.meta.url).href,
  'kit': new URL('../../assets/images/creatures/forest-animals/forest-animal-young.webp', import.meta.url).href,
  'lilia-bandaged': new URL('../../assets/images/characters/lilia/actions/lilia-bandaged-revised.webp', import.meta.url).href,
  'lilia-seated': new URL('../../assets/images/characters/lilia/actions/lilia-seated-revised.webp', import.meta.url).href,
  'lulu': new URL('../../assets/images/creatures/lulu/lulu.webp', import.meta.url).href,
  'mina-seated': new URL('../../assets/images/characters/mina/actions/mina-seated-revised.webp', import.meta.url).href,
  'porch': new URL('../../assets/images/backgrounds/silver-fawn-inn/porch.webp', import.meta.url).href,
  'sprout': new URL('../../assets/images/props/field/sprout.webp', import.meta.url).href,
  'tea-table': new URL('../../assets/images/props/dining/tea-table.webp', import.meta.url).href,
  'tracks': new URL('../../assets/images/props/field/ep02-tracks.webp', import.meta.url).href,
  'wolf': new URL('../../assets/images/creatures/wolves/forest-wolf.webp', import.meta.url).href,
};
export const prop = (id: string) => images[id];
export const figures: Record<string, string> = {
  lilia: new URL('../../assets/images/characters/lilia/standing/lilia-full-body.png', import.meta.url).href,
  mina: new URL('../../assets/images/characters/mina/standing/mina-full-body.png', import.meta.url).href,
  elis: new URL('../../assets/images/collections/tactical-battle/v2/unit-elis.png', import.meta.url).href,
  lulu: prop('lulu'),
  elder: prop('elder'),
  kit: prop('kit'),
};
export const soundFiles = {
  ...import.meta.glob('../../assets/audio/sfx/ep01/*.wav', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
  ...import.meta.glob('../../assets/audio/sfx/inn/inn-foley-v1/runtime/*.wav', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
} as Record<string, string>;
