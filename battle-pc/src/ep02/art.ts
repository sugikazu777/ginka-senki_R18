import forest from '../../assets/ep02/hollow.webp?url';
import porch from '../../assets/ep02/porch.webp?url';
import morning from '../../assets/adv-bgm/breakfast-yue2-full/song.mp3?url';
import evening from '../../assets/adv-bgm/dinner-yue2-full/song.mp3?url';
import tense from '../../assets/s01-bgm/kusakage-full.mp3?url';
import street from '../../assets/ch01-adv/bg-street.webp?url';
import sunset from '../../assets/ep01/road-evening.webp?url';
export { forest, porch, morning, evening, tense, street, sunset };
const sprites = import.meta.glob('../../assets/ep02/*.webp', {
  eager: true,
  import: 'default',
  query: '?url',
}) as Record<string, string>;
export const prop = (id: string) =>
  sprites['../../assets/ep02/' + id + '.webp'];
export const figures: Record<string, string> = {
  lilia: new URL('../../assets/ep01/standing/lilia.png', import.meta.url).href,
  mina: new URL('../../assets/ep01/standing/mina.png', import.meta.url).href,
  elis: new URL('../../assets/s01-v2/unit-elis.png', import.meta.url).href,
  lulu: prop('lulu'),
  elder: prop('elder'),
  kit: prop('kit'),
};
export const soundFiles = {
  ...import.meta.glob('../../assets/ep01/sfx/*.wav', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
  ...import.meta.glob('../../assets/adv-sfx/inn-foley-v1/runtime/*.wav', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
} as Record<string, string>;
