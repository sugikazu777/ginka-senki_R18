import {validMonsterSheet} from './monsterSheet';
import './reactions.css';
import {beastCue} from './beastReactions';

const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const sheets = import.meta.glob<string>(
  '../../assets/images/collections/tactical-battle/reaction-v1/*.webp',
  { eager: true, query: '?url', import: 'default' },
);
const textures = new Map<string, HTMLImageElement>();

// Request only the cast on this map. Never delay contact for a texture.
export function prepareReaction(id: string) {
  if (quiet.matches || textures.has(id)) return;
  const url = sheets['../../assets/images/collections/tactical-battle/reaction-v1/' + id + '.webp'];
  if (!url) return;
  const image = new Image();
  textures.set(id, image);
  image.onerror = () => textures.delete(id);
  image.src = url;
}

function strip(id: string, rows: number, cls: string) {
  const image = textures.get(id);
  if (quiet.matches || !image || !validMonsterSheet(image, rows)) return;
  const layer = document.createElement('span');
  layer.className = cls;
  layer.setAttribute('aria-hidden', 'true');
  layer.style.backgroundImage = 'url("' + image.src + '")';
  layer.style.backgroundSize = '800% ' + rows * 100 + '%';
  return layer;
}

// Dodge distance, lift and refracted light. Offsets apply to the artwork alone.
const responses: Record<string, [number, number, string]> = {
  lilia: [54, 12, '#adebff'], mina: [58, 27, '#ffdc84'], elis: [42, 9, '#87ffd6'],
  fiona: [33, 4, '#ffcd70'], rosa: [51, 12, '#ff878c'], serena: [47, 19, '#ca93ff'],
};
const directions = ['back-right','back-left','front-right','front-left'];

// Leave the silhouette at the abandoned position. Sample the first frame of
// the actual direction's dodge row, without duplicating the gauge or idle clip.
function afterimage(figure:HTMLElement, sheet:HTMLElement, tint:string) {
  const echo=document.createElement('span');
  echo.className='dodge-echo';
  echo.setAttribute('aria-hidden','true');
  const silhouette=document.createElement('i');
  silhouette.style.left=sheet.style.left;
  silhouette.style.maskImage=sheet.style.backgroundImage;
  silhouette.style.maskSize=sheet.style.backgroundSize;
  silhouette.style.maskPosition='0% '+sheet.style.backgroundPositionY;
  echo.style.setProperty('--glint',tint);
  echo.append(silhouette);
  figure.before(echo);
  return echo;
}

// The strike canvas already faces the direction of travel. Sweep below the face,
// with a few flecks of light that drift past the empty position.
function slipstream(c:CanvasRenderingContext2D,t:number,tint:string) {
  if(t>=.85)return;
  c.save();
  const fade=1-t/.85;
  const drift=1-fade**3;
  c.shadowColor=tint;
  c.shadowBlur=6;
  c.globalAlpha=.9*fade;
  const silk=c.createLinearGradient(-48,0,60,0);
  silk.addColorStop(0,tint+'00');
  silk.addColorStop(.5,'white');
  silk.addColorStop(1,tint+'00');
  c.fillStyle=silk;
  c.beginPath();
  c.moveTo(-55,2+drift*38);
  c.quadraticCurveTo(4,54+drift*15,64,16-drift*36);
  c.quadraticCurveTo(9,65+drift*8,-55,2+drift*38);
  c.fill();
  for(let i=0;i<7;i++){
    c.save();
    c.translate(26-(i%3*36+33)*drift,34-i*11-(i%4*13+6)*drift);
    c.rotate(i*1.7+drift*3);
    c.scale(1,Math.max(.15,Math.abs(Math.cos(i+t*5))));
    c.fillStyle=i%2?tint:'#fff';
    c.beginPath();
    c.moveTo(-8,1);
    c.quadraticCurveTo(-1,-6,7,0);
    c.quadraticCurveTo(2,5,-8,1);
    c.fill();
    c.restore();
  }
  c.restore();
}

// The first four rows also contain the individual ready poses before contact.
export function allyPose(id:string,direction:string,hit=true){
  const facing = directions.indexOf(direction);
  const sheet = strip(id, 8, hit ? 'answer-pose brace' : 'answer-pose dodge');
  if (!sheet || facing < 0 || !responses[id]) return;
  // Same 256px crop inside the 384px motion cell as the idle clips.
  sheet.style.left = (facing % 2 ? 88 : 48) / 384 * 100 + '%';
  sheet.style.backgroundPositionY = ((hit ? 0 : 4) + facing) * 100 / 7 + '%';
  return sheet;
}

export function defend(figure: HTMLElement, id: string, hit: boolean, side: number, connected = false) {
  // Fiona's riposte starts with a sidestep, her parry behind the raised shield.
  const braceRow = connected && id === 'fiona' ? !hit : hit;
  const sheet=allyPose(id,figure.dataset.facing ?? 'back-right',braceRow);
  if(!sheet)return;
  const [distance, lift, tint] = responses[id];
  figure.append(sheet);
  const echo=hit?undefined:afterimage(figure,sheet,tint);
  return {
    // Advance into the contact frame, then release back to the original stance.
    pose(windup: number, after: number) {
      const progress = after > 0 ? Math.min(1, (1 - after) * 1.35)
        : Math.max(0, (windup - (hit ? .38 : .28)) / (hit ? .62 : .72));
      const end = connected && braceRow && ['fiona','rosa','serena'].includes(id) ? 6 : 7;
      sheet.style.backgroundPositionX = Math.round(progress * end) * 100 / 7 + '%';
      if (connected) {
        sheet.hidden = after > .14;
        // Slide the off-centred reaction crop back onto the attack anchor.
        const left = figure.dataset.facing?.endsWith('left');
        sheet.style.left = (64 + (left ? 24 : -16) * (1 - progress)) / 384 * 100 + '%';
      }
      if (hit) return;
      const travel = Math.sin(Math.PI * progress / 2);
      figure.style.translate = side * distance * travel + 'px ' + -lift * travel ** 2 + 'px';
      if(echo){
        const fade=Math.min(1,after/.58);
        echo.style.opacity=String(.63*travel**2*(1-fade));
        echo.style.translate=(-side*fade*13)+'px '+(-fade*16)+'px';
      }
    },
    glints(c: CanvasRenderingContext2D, t: number) {
      if (!hit) return slipstream(c,t,tint);
      if (t >= .72 || id === 'fiona' || id === 'mina') return;
      const magic = id === 'serena' || id === 'elis';
      c.save();
      c.fillStyle = '#fff';
      c.shadowColor = tint;
      c.shadowBlur = 5;
      c.globalAlpha = 1 - t / .72;
      for (let i = 0; i < 5; i++) {
        c.save();
        c.translate(-15 + (i - 2) * (7 + t * 19), (i % 2 ? 15 : -4) - t * (52 + 13 * i));
        c.rotate(magic ? i + t : (i - 2) * .43);
        c.fillRect(-.8, -5, 1.6, magic ? 10 : 14);
        if (magic) c.fillRect(-4, -.8, 8, 1.6);
        c.restore();
      }
      c.restore();
    },
    remove() { echo?.remove(); sheet.remove(); },
  };
}

// Reuse the lock-on and entrance clocks, including when a take is unavailable.
export function signal(node: HTMLElement, duration: number, right?: boolean, delay = 0, cue?:'listen'|'flinch'|'prepare') {
  const id = node.dataset.beast;
  const base = node.querySelector('img');
  if (!id || !base?.naturalWidth || node.querySelector('.beast-signal')) return;
  const take = cue && !quiet.matches && beastCue(id,cue);
  const clip = take ? document.createElement('span') : strip(id, 1, 'beast-signal');
  if (!clip) return;
  if(take){
    clip.className='beast-signal';
    clip.setAttribute('aria-hidden','true');
    clip.dataset.behavior=take.action;
    clip.style.backgroundImage='url("'+take.url+'")';
    clip.style.backgroundSize='800% '+take.rows*100+'%';
  }
  const size = take ? take.size : 1024 / (id === 'archer' ? 672 : 816);
  clip.style.width = size * 100 + '%';
  clip.style.bottom = (base.naturalHeight / base.naturalWidth - size) * 50 + '%';
  clip.style.setProperty('--signal-time', duration + 'ms');
  clip.style.setProperty('--signal-delay', delay + 'ms');
  clip.classList.toggle('right', right ?? node.classList.contains('watch-right'));
  node.insertBefore(clip, node.querySelector('.map-hp'));
  if(take && take.action==='dive')clip.animate([
    {transform:'translate(0,0)'},{transform:'translate(3%,-14%)',offset:.28},
    {transform:'translate(-9%,4%)',offset:.87},{transform:'translate(-6%,2%)'},
  ],{duration,delay,easing:'ease-in-out'});
  const motion = clip.animate(
    take ? take.frames : Array.from({length:8}, (_, i) => ({backgroundPositionX: i * 100 / 7 + '%', easing:'steps(1,end)'})),
    {duration,delay,fill:'backwards'},
  );
  const remove = () => clip.remove();
  motion.onfinish = motion.oncancel = remove;
  return () => { motion.cancel(); remove(); };
}
