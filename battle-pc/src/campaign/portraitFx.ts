import {detailPortraits} from '../s01/art';
import {faceUrl} from './fieldFaces';
import './portraitFx.css';

const light: Record<string, string> = {
  lilia:'#8ad9ff', mina:'#a3f5a8', elis:'#8bffdf',
  fiona:'#ffb8be', rosa:'#ff9468', serena:'#d2afff',
};

type Reaction = 'attack' | 'heal' | 'evade' | 'hurt' | 'recover' | 'voice';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// All cues are fire-and-forget. Combat timing and the camera stay with the board.
export class PortraitFx {
  private readonly images = new Map<string, HTMLImageElement>();
  private current?: HTMLElement;

  constructor(private field: HTMLElement, party: string[]) {
    for (const id of party) {
      if (!detailPortraits[id]) continue;
      const img = new Image();
      img.src = detailPortraits[id];
      img.alt = '';
      void img.decode().catch(() => {});
      this.images.set(id,img);
    }
  }

  clear() {
    this.current?.remove();
    this.current = undefined;
  }

  react(uid: string, event: Reaction) {
    if (reduced.matches) return;
    const card = this.field.querySelector<HTMLButtonElement>('#cards .card[data-uid="'+CSS.escape(uid)+'"]');
    const face = card?.querySelector<HTMLElement>('.card-portrait-window');
    if (!card || card.disabled || !face) return;
    const damage = event === 'hurt';
    const color = damage ? '#ff5b47' : event === 'recover' || event === 'heal' ? '#70ffbc'
      : event === 'evade' ? '#89e3ff' : '#ffe3a0';
    const duration = event === 'voice' ? 500 : 630;
    const flash = document.createElement('i');
    flash.className = 'portrait-flare';
    flash.setAttribute('aria-hidden','true');
    flash.style.color = color;
    face.append(flash);
    flash.animate([{opacity:0},{opacity:1,offset:.13},{opacity:0}],{duration}).onfinish = () => flash.remove();
    if (damage || event === 'evade') {
      const dx = damage ? -4 : 7;
      face.animate([{translate:'0'},{translate:dx+'px',offset:.24},
        {translate:-dx*.4+'px',offset:.5},{translate:'0'}],{duration:300});
    } else {
      face.animate([{filter:'brightness(1)'},{filter:'brightness(1.2)',offset:.25},
        {filter:'brightness(1)'}],{duration});
    }
  }

  cutIn(id: string, source: HTMLElement, target: HTMLElement, healing = false) {
    const image = this.images.get(id);
    if (reduced.matches || !image?.naturalWidth ||
        document.querySelector('#battle-talk > *, .meteor-cut, dialog[open]')) return;
    // Project both pieces into screen space after camera movement. Keep the
    // portrait outside the attack path even on narrow viewports or high zoom.
    const bounds = this.field.getBoundingClientRect();
    const scale = bounds.height / this.field.offsetHeight;
    const a = source.getBoundingClientRect(), b = target.getBoundingClientRect();
    const left = Math.min(a.left,b.left) - bounds.left;
    const right = bounds.right - Math.max(a.right,b.right);
    if (Math.max(left,right) < 430*scale) return;
    const pieces = Array.from(this.field.querySelectorAll('.piece:not([hidden]), .map-hp'),
      node => node.getBoundingClientRect());
    const slots = [236,327].flatMap(top => [false,true].map(flip => ({top,flip})));
    const slot = slots.find(({top,flip}) => {
      if ((flip ? right : left) < 430*scale) return false;
      const y = bounds.top + top*scale;
      const x = flip ? bounds.right - 396*scale : bounds.left;
      return !pieces.some(r => r.width && r.right > x && r.left < x+396*scale &&
        r.top < y+146*scale && r.bottom > y);
    });
    if (!slot) return;
    image.src=faceUrl(id,healing?'trust':'resolve');
    this.clear();
    const strip = document.createElement('div');
    strip.className = 'portrait-cut' + (slot.flip ? ' from-right' : '');
    strip.style.top = slot.top+'px';
    strip.setAttribute('aria-hidden','true');
    strip.dataset.character = id;
    strip.style.setProperty('--tint',light[id] ?? '#ffdb95');
    const panel = document.createElement('div');
    panel.className = 'portrait-panel';
    const rays = document.createElement('i');
    rays.className = 'portrait-rays';
    panel.append(image,rays);
    const spark = document.createElement('i');
    spark.className = 'portrait-star';
    strip.append(panel,spark);
    this.field.append(strip);
    this.current = strip;
    const duration = healing ? 1020 : 790;
    const side = slot.flip ? 1 : -1;
    strip.animate([
      {opacity:0, translate:side*135+'px 0', easing:'ease-out'},
      {opacity:1, translate:'0 0', offset:.16},
      {opacity:1, translate:'0 0', offset:.73, easing:'ease-in'},
      {opacity:0, translate:side*58+'px 0'},
    ],{duration}).onfinish = () => {
      if (this.current === strip) this.clear();
    };
    spark.animate([{opacity:0,scale:.2},{opacity:1,scale:1.15,offset:.3},{opacity:0,scale:.4}],{duration});
    image.animate([{translate:side*17+'px 0',scale:1.05},{translate:-side*9+'px 0',scale:1}],
      {duration,easing:'ease-out'});
    rays.animate([{translate:'-120% 0'},{translate:'140% 0'}],{duration:duration*.72,easing:'ease-out',fill:'forwards'});
  }
}
