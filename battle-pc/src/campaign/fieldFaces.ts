import {detailPortraits} from '../s01/art';

const faces = import.meta.glob<string>(
  '../../assets/images/collections/tactical-battle/faces-v1/*.webp',
  {eager:true, query:'?url', import:'default'},
);

export function faceUrl(id:string, mood:string) {
  return faces['../../assets/images/collections/tactical-battle/faces-v1/'+id+'-'+mood+'.webp'] ?? detailPortraits[id];
}

// Don't replace the panel or its stats when recovering or delivering a line.
export function showFace(details:HTMLElement, mood:string) {
  const img=details.querySelector<HTMLImageElement>('img.detail-portrait[data-character]');
  if (!img) return;
  const id=img.dataset.character!;
  const url=faceUrl(id,mood);
  if (!url) return;
  details.dataset.mood=mood;
  img.dataset.expression=mood;
  if (img.getAttribute('src')!==url) img.src=url;
}
