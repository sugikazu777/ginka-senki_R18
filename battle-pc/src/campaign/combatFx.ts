import {dust,prepareReturn} from './fieldMotion';
import {defend} from './reactions';
import {exchangeClip, handoff} from './exchangeClip';
import type { Exchange } from './exchangePlan';
import type { Sound } from './combatSound';
import type { Unit } from '../engine';
import type { BattleEvent } from '../engine/battle/api';
import { frontLeftStrip } from './frontLeft';
import { battlePose } from './allyFacing';
import { clearActionPose, prepareRecovery, recovery } from './followThrough';
import type { guardCue } from './guardCue';
import {bladeTrail, shieldBloom, shieldRipple, shotTrail, signature} from './signature';
import { silverBloom } from './ginkaFx';
import { attackFrame, timeline } from '../s01/motion';
import { gameId } from './encounter';
import { attackSprite, enemyMotion, poseStrike } from './enemyMotions';
import {enemyDuration} from './enemyPace';
import {chiefs,chiefWake} from './chiefFx';

type Strike = Extract<BattleEvent, { type: 'strike' }>;
type Brush = CanvasRenderingContext2D;
// Small, short-lived canvases with many different glows. Prefer software raster
// here so a cold GPU pipeline doesn't block the first contact frame.
export const effectSurface: CanvasRenderingContext2DSettings = { willReadFrequently:true };
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (t: number) => 1 - (1 - t) ** 3;
const contact = 0.47;
const release = 0.26;
// Start loading the directions used by this battle before the attack clock.
// A sheet that hasn't arrived yet still takes the normal decode/fallback path.
const attackSheets = new Map<string,HTMLImageElement>();
export function attackSheet(url:string) {
  let sheet=attackSheets.get(url);
  if (!sheet) {
    sheet=new Image();
    attackSheets.set(url,sheet);
    sheet.onerror=()=>attackSheets.delete(url);
    sheet.src=url;
  }
  return sheet;
}
export function prepareStrikes(units:Unit[]) {
  const warmed=new Set<string>();
  for (const unit of units) {
    if (!unit.alive || warmed.has(unit.id)) continue;
    warmed.add(unit.id);
    const id=gameId(unit.id);
    if (unit.team==='enemy') {
      const url=enemyMotion(unit.id)?.url;
      if (url) void attackSheet(url).decode().catch(()=>{});
      continue;
    }
    prepareRecovery(id);
    for (const [x,y] of [[1,1],[-1,1],[1,-1],[-1,-1]]) {
      const pose=battlePose(id,{x:0,y:0},{x,y});
      if (!pose.url) continue;
      const sheet=attackSheet(pose.url);
      void sheet.decode().then(()=>{
        if (pose.direction!=='front-left') return;
        frontLeftStrip(id,sheet);
        if(id==='mina')frontLeftStrip(id,sheet,true);
      }).catch(()=>{});
    }
  }
}
const silver = '#8ee9ff',
  gold = '#ffc451',
  amber = '#ff7850';
const accents:Record<string,string> = {
  lilia:silver, mina:gold, fiona:'#ffc064', rosa:'#ff4266', serena:'#c09aff',
};

// Use displayed positions. The engine has already resolved the whole phase,
// including later moves, counterattacks and casualties.
export function feet(piece: HTMLElement) {
  return { x: parseFloat(piece.style.left), y: parseFloat(piece.style.top) };
}

function flare(c: Brush, radius: number, color: string) {
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, radius);
  glow.addColorStop(0, '#fff');
  glow.addColorStop(0.25, color);
  glow.addColorStop(1, color + '00');
  c.fillStyle = glow;
  c.fillRect(-radius, -radius, radius * 2, radius * 2);
}

// A tapered crescent traced from the weapon's leading edge, not a full ring.
function slash(c: Brush, progress: number, color: string, claws: boolean) {
  if (progress <= 0 || progress >= 1) return;
  c.save();
  c.globalAlpha = clamp((1 - progress) * 2);
  if (!claws) {
    // The sword travels outside the attacker's silhouette, past the target's shoulder.
    const start = -1.75 + 3.2 * progress ** 3,
      end = -1.75 + 3.2 * ease(progress);
    c.shadowColor = color;
    c.shadowBlur = 10;
    for (const [width, fill] of [
      [15, color],
      [7, '#fffeee'],
    ] as const) {
      c.beginPath();
      c.arc(-12, 0, 66, start, end);
      for (let i = 24; i >= 0; i--) {
        const angle = start + ((end - start) * i) / 24,
          r = 66 - width * Math.sin((Math.PI * i) / 24);
        c.lineTo(-12 + r * Math.cos(angle), r * Math.sin(angle));
      }
      c.fillStyle = fill;
      c.fill();
    }
    c.restore();
    return;
  }
  c.rotate(-0.65);
  const head = -68 + 146 * ease(progress),
    tail = -68 + 146 * progress ** 3;
  for (const offset of [-17, 0, 17]) {
    c.save();
    c.translate(offset, 0);
    c.shadowColor = color;
    c.shadowBlur = 11;
    for (const [w, fill] of [
      [6, color],
      [2, '#fffef0'],
    ] as const) {
      c.beginPath();
      c.moveTo(-21, tail);
      c.quadraticCurveTo(16 + w, (head + tail) / 2, 0, head);
      c.quadraticCurveTo(16 - w, (head + tail) / 2, -21, tail);
      c.fillStyle = fill;
      c.fill();
    }
    c.restore();
  }
  c.restore();
}

function projectile(c: Brush, x: number, y: number, t: number, shot: 'arrow' | 'wind' | 'magic', motif:string | undefined, critical:boolean) {
  const arrow = shot === 'arrow';
  const arc = arrow ? 27 : 10;
  const personal = (arrow && motif==='mina') || (shot==='magic' && motif==='serena');
  if (personal) shotTrail(c,x,y,arc,t,!arrow,critical);
  if (t < 0 || t > 1) return;
  c.save();
  c.translate(x * (1 - t), y * (1 - t) - 4 * arc * t * (1 - t));
  c.rotate(Math.atan2(-y - 4 * arc * (1 - 2 * t), -x));
  const color = arrow ? '#ffda76' : shot === 'wind' ? '#afffea' : personal ? '#9261ff' : '#ae94ff';
  c.shadowColor = color;
  c.shadowBlur = 8;
  if (!personal) {
    const trail = c.createLinearGradient(-90, 0, 0, 0);
    trail.addColorStop(0, color + '00');
    trail.addColorStop(1, color);
    c.fillStyle = trail;
    c.fillRect(-90, -2, 90, 4);
  }
  if (arrow) {
    c.fillStyle = '#573620';
    c.fillRect(-52, -2, 51, 4);
    c.fillStyle = '#fff7c4';
    c.fillRect(-52, -1.5, 50, 1.6);
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(2, 0);
      c.lineTo(-14, side * 6);
      c.lineTo(-11, 0);
      c.moveTo(-39, 0);
      c.lineTo(-48, side * 5);
      c.lineTo(-57, side * 5);
      c.lineTo(-52, 0);
      c.fill();
    }
  } else if (shot === 'wind') {
    c.fillStyle = '#effff9';
    c.beginPath();
    c.moveTo(-29, -32);
    c.quadraticCurveTo(25, 0, -29, 32);
    c.quadraticCurveTo(10, 0, -29, -32);
    c.fill();
  } else flare(c, 20, color);
  c.restore();
}

// The cinematic already shows the release. Continue the same shot across the board.
function meteorTrail(c: Brush, x: number, y: number, travel: number, golden: boolean) {
  if (travel >= 2.5) return;
  c.save();
  const distance = Math.hypot(x, y);
  c.rotate(Math.atan2(-y, -x));
  c.translate(-distance * Math.max(0, 1 - travel), 0);
  c.globalAlpha = clamp((2.5 - travel) / 1.5);
  const tail = c.createLinearGradient(-distance, 0, 0, 0);
  tail.addColorStop(0, golden ? '#ffc45100' : '#44ffb700');
  tail.addColorStop(.8, golden ? '#ffdf89' : '#73ffcd');
  tail.addColorStop(1, '#ffffff');
  c.shadowColor = golden ? gold : '#36ffab';
  c.shadowBlur = 15;
  c.fillStyle = tail;
  c.beginPath();
  c.moveTo(-distance, 0);
  c.lineTo(-9, -6);
  c.lineTo(8, 0);
  c.lineTo(-9, 6);
  c.fill();
  flare(c, 26, golden ? '#ffe39a' : '#95ffd1');
  c.restore();
}

function impact(c: Brush, t: number, color: string, shield: boolean, crit: boolean) {
  c.save();
  c.globalAlpha = 1 - t;
  const size = crit ? 1.4 : 1;
  c.scale(size, size);
  if (shield) {
    c.strokeStyle = '#fff8c2';
    c.fillStyle = '#ffbe4944';
    c.shadowColor = gold;
    c.shadowBlur = 12;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, -40);
    c.lineTo(31, -27);
    c.quadraticCurveTo(32, 21, 0, 40);
    c.quadraticCurveTo(-32, 21, -31, -27);
    c.closePath();
    c.fill();
    c.stroke();
  }
  flare(c, 38 * (1 - t) + 3, color);
  for (let i = 0; i < (crit ? 20 : 12); i++) {
    c.rotate(2.4);
    const d = (32 + (i % 5) * 10) * ease(t);
    c.fillStyle = i % 2 ? color : '#fffee0';
    c.beginPath();
    c.moveTo(d, 0);
    c.lineTo(d + 6, 2);
    c.lineTo(d + 24 * (1 - t) + 8, 0);
    c.lineTo(d + 6, -2);
    c.fill();
  }
  c.restore();
}

export function floatResult(
  layer: HTMLElement,
  piece: HTMLElement,
  event: Strike | Extract<BattleEvent, { type: 'healed' }>,
  intercept?: ReturnType<typeof guardCue>['intercept'],
) {
  const { x, y } = intercept?.impact ?? feet(piece);
  const label = document.createElement('span');
  const heal = event.type === 'healed';
  const kind = heal
    ? 'heal'
    : !event.hit
      ? 'miss'
      : event.shield
        ? 'shield'
        : event.crit
          ? 'critical'
          : 'damage';
  label.className = 'combat-number ' + kind;
  label.textContent = heal
    ? '+' + event.amount
    : !event.hit
      ? piece.classList.contains('wagon')
        ? '外れ'
        : '回避'
      : (event.shield ? '大盾 ' : event.crit ? '必殺！ ' : '') + event.damage;
  label.style.left = x + 'px';
  const aboveHead = intercept || (kind === 'miss' && piece.dataset.hero) ? 188 : 140;
  label.style.top = y - (piece.classList.contains('player') ? aboveHead : 90) + 'px';
  layer.append(label);
  label
    .animate(
      [
        { opacity: 0, transform: 'translateY(12px) scale(.7)' },
        { opacity: 1, transform: 'translateY(-6px) scale(1.22)', offset: 0.14 },
        { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.32 },
        { opacity: 1, transform: 'translateY(-9px)', offset: 0.72 },
        { opacity: 0, transform: 'translateY(-28px)' },
      ],
      { duration: 720 },
    )
    .finished.finally(() => label.remove());
}

export async function playStrike(
  world: HTMLElement,
  source: HTMLElement,
  target: HTMLElement,
  attacker: Unit,
  event: Strike,
  onContact: () => void,
  effect?: 'meteor' | 'ginka-arrow' | 'ginka-blade',
  sound?: Sound,
  personal = !effect,
  dodged = false,
  intercept?: ReturnType<typeof guardCue>['intercept'],
  exchange?: Exchange,
  speed = 1,
) {
  const meteor = effect === 'meteor' || effect === 'ginka-arrow';
  const a = feet(source),
    b = intercept?.impact ?? feet(target),
    dx = b.x - a.x,
    dy = b.y - a.y;
  const side = dx < 0 ? -1 : 1;
  const ally = attacker.team === 'player';
  const motion = ally ? undefined : enemyMotion(attacker.id);
  const bow = ally && attacker.weapon.type === 'bow';
  const shot = ally
    ? bow ? 'arrow' : ['magic', 'staff'].includes(attacker.weapon.type) ? 'magic' : undefined
    : motion?.shot;
  const hero = gameId(attacker.id);
  const motif = personal && ally && !effect && !event.skill && accents[hero] ? hero : undefined;
  const chief = !ally && attacker.boss && !effect && chiefs[attacker.id];
  const color = effect === 'meteor' ? '#7effc6' : event.shield ? gold : chief ? chief.light :
    personal && ally ? accents[hero]??silver : event.crit||bow ? gold : ally ? silver : amber;
  const figure = source.querySelector<HTMLElement>('.map-figure');
  const idle = figure ?? source.querySelector('img')!;
  const victim = target.querySelector<HTMLElement>('.map-figure, img')!;
  const pose = !meteor && figure ? battlePose(hero, a, b) : undefined;
  const atlas = pose?.url;
  const normal = personal && !effect && !event.skill;
  const defender = normal && !ally ? target.dataset.hero : undefined;
  const cover = defender === 'fiona' && !!intercept;
  const regainsStance = defender === 'elis' && !event.defeated;
  const answer = cover ? ['cover', 'recover'] : regainsStance ? [event.hit ? 'recover' : 'slip']
    : exchange?.defending ? exchange.connect : undefined;
  const clips = Promise.all([
    exchangeClip(figure, hero, pose?.direction, normal && ally ? exchange?.attack : undefined),
    exchangeClip(figure, hero, pose?.direction, normal && ally ? exchange?.connect : undefined),
    exchangeClip(victim, defender, victim.dataset.facing, answer),
  ]);
  // Do not hide the original pose until the replacement sheet is available.
  const url = motion?.url ?? atlas;
  const sheet = url ? attackSheet(url) : new Image();
  const ready =
    url &&
    (sheet.complete
      ? !!sheet.naturalWidth
      : await sheet.decode().then(
          () => true,
          () => false,
        ));
  const [attack, chain, response] = await clips;
  const sprite = ready && motion ? attackSprite(motion, attacker.id) : undefined;
  const finish = ready && figure && pose && personal && ally && !effect && !event.skill
    ? recovery(figure, pose) : undefined;
  const model = sprite ?? idle;
  // Meet the moving shield with the leading edge of the attack sprite.
  const height = target.classList.contains('player') ? 82 : 42;
  const blockLunge = intercept && !shot ? {
    x: dx - side * Math.min(72, source.offsetWidth * .58),
    y: dy - height + (attacker.id === 'armor' || attacker.id === 'ingrid' ? 42 : 9),
  } : undefined;
  const fx = document.createElement('canvas');
  fx.className = 'combat-fx';
  fx.dataset.effect = effect ?? shot ?? (ally ? 'sword' : 'claw');
  const x0 = Math.min(a.x, b.x) - 170,
    y0 = Math.min(a.y, b.y) - 220;
  fx.width = Math.ceil(Math.abs(dx) + 340);
  fx.height = Math.ceil(Math.abs(dy) + 340);
  fx.style.left = x0 + 'px';
  fx.style.top = y0 + 'px';
  const c = fx.getContext('2d', effectSurface)!;
  c.translate(b.x - x0, b.y - height - y0);
  world.append(fx);
  if (sprite) {
    source.prepend(sprite);
    idle.style.visibility = 'hidden';
  }
  if (!ally && side > 0) model.style.scale = '-1 1';
  if (figure && ready) {
    const strip = pose?.direction === 'front-left' ? frontLeftStrip(pose.id, sheet) : atlas;
    figure.style.backgroundImage = 'url("' + strip + '")';
    figure.classList.add('atlas-step');
  }
  let struck = false, released = false;
  const heavy = !ally && (attacker.id === 'armor' || attacker.id === 'ingrid');
  const reply=personal && !effect && event.role!=='active';
  if(reply) {
    prepareReturn(source,event.role,dodged && !shot,side);
    if(!ally && !shot) {
      sound?.(heavy?'bear':'wolf',1.14,.32);
      if(!sprite)model.animate([{transform:'scaleY(.8)'},{transform:'scaleY(1)'}],{duration:145});
    }
  }
  const baseDuration = effect === 'ginka-arrow' ? 590 : effect === 'ginka-blade' ? 980 : event.crit ? 900 : reply ? (dodged ? 575 : 655) : 760;
  const duration = ally ? baseDuration : enemyDuration(baseDuration);
  const bossFall = !effect && event.defeated && target.classList.contains('boss');
  const stop = !event.hit || meteor ? 0 : bossFall ? 175 : event.crit ? 105 : event.shield ? 76 : 58;
  const reaction = !ally && personal && !effect && target.dataset.hero && !(cover && response)
    ? defend(victim, target.dataset.hero, event.hit, side, !!response) : undefined;
  try {
    if (!meteor) {
      if (bow) sound?.('draw');
      else if (shot === 'magic') sound?.('magic');
      else if (!ally && !shot) sound?.('pounce', heavy ? .85 : 1);
    }
    await timeline(
      duration + stop,
      () => speed,
      (clock) => {
        // Hold the contact pose on the same clock as the projectile and recoil.
        const elapsed = clock * (duration + stop);
        const hold = Math.min(stop, Math.max(0, elapsed - duration * contact));
        let p = (elapsed - hold) / duration;
        if (hold > 0 && hold < stop) p = contact;
        if (!meteor && !released && p >= (shot === 'arrow' ? release : .24)) {
          released = true;
          if (bow) sound?.('loose');
          else if (shot === 'wind') sound?.('miss', .85);
          else if (ally && !shot) sound?.('blade');
        }
        if (meteor) p = release + (1 - release) * p;
        const windup = clamp(p / contact),
          after = clamp((p - contact) / (1 - contact));
        if (!struck && p >= contact) {
          struck = true;
          if (!meteor) {
            if (!event.hit) sound?.('miss', 1.14);
            else if (event.shield) sound?.('shield');
            else {
              const cue = bow ? 'pierce' : shot ? 'burst' : ally ? 'cut' : 'claw';
              sound?.(cue, heavy ? .8 : 1, event.crit ? .5 : 1);
              if (event.crit) {
                sound?.('critical');
                world.animate([
                  { translate: '0px' }, { translate: side * 5 + 'px -2px' },
                  { translate: -side * 3 + 'px 1px' }, { translate: side * 2 + 'px' },
                  { translate: '0px' },
                ], { duration: 175, easing: 'ease-out' });
              }
            }
          }
          if(personal && !effect && !shot) dust(target,side,!event.hit);
          onContact();
          if (event.hit && effect === 'ginka-arrow') sound?.('pierce');
          if (event.hit && effect === 'ginka-blade') sound?.('bloom', 1.12, .58);
        }
        const push = meteor ? 0 : Math.sin(Math.PI * clamp((p - 0.14) / 0.66)) ** 2;
        const lunge = (motion?.travel ?? (shot ? .035 : ally ? .14 : .41)) * (reply && !shot?1.18:1);
        if(reply && !shot) model.style.rotate=side*(1-windup)*(dodged?13:7)+'deg';
        const lift = (motion?.lift ?? (ally ? 0 : 21)) * push;
        model.style.translate =
          (blockLunge?.x ?? dx * lunge) * push -
          side * (meteor ? 0 : blockLunge ? 39 : 7) * Math.sin(windup * Math.PI) +
          'px ' +
          (blockLunge ? blockLunge.y * push : dy * lunge * push - lift) +
          'px';
        if (chain && after > 0) {
          attack?.remove();
          chain.draw(handoff * clamp((after - .14) / .86));
        } else if (attack && (bow ? p < release : p <= contact)) {
          // The archer changes from drawn to loose on the projectile clock.
          const t = clamp(p / (shot ? release : contact));
          attack.draw(exchange?.linked ? handoff + (1 - handoff) * t : t);
        } else if (finish && after > 0) {
          attack?.remove();
          // Keep the extended pose during hit stop. Return to guard a little
          // early if the target can still answer, especially on a riposte.
          finish.draw(event.defeated ? after * .65 : after * (reply ? 1.2 : 1.08));
        } else if (figure && ready) {
          attack?.remove();
          const frame = bow && attack && p < contact ? 10 :
            attackFrame(p < contact ? windup * (bow ? 0.8 : 0.62) : 0.62 + after * 0.38);
          figure.style.backgroundPosition = ((frame % 4) * 100) / 3 + '% 100%';
        }
        if (sprite && motion) poseStrike(sprite, motion, p, shot ? release : contact);
        const recoil = event.hit
          ? Math.sin(Math.PI * clamp(after * 1.7)) * (event.shield ? 4 : 15)
          : Math.sin(Math.PI * clamp((p - 0.27) / 0.65)) * 37;
        intercept?.pose(windup, after);
        reaction?.pose(windup, after);
        if (response) {
          if (cover) {
            const step = clamp((windup - .06) / .78);
            const retreat = clamp((after - .29) / .71);
            response.draw((15 * step + 16 * retreat) / 31);
          } else if (after > .14) {
            response.draw((regainsStance ? 1 : handoff) * clamp((after - .14) / .86));
          }
        }
        if (event.hit || !reaction) {
          victim.style.translate = side * recoil + 'px ' + (event.hit ? 0 : -recoil * 0.42) + 'px';
          victim.style.filter = event.hit && struck && after < .24 ? (intercept ? 'brightness(1.25)' : 'brightness(1.85)')
            : !event.hit && recoil > 12 ? 'drop-shadow(' + -side * 16 + 'px 6px 2px #b7eaff72)' : '';
        }
        c.clearRect(x0 - b.x, y0 - b.y + height, fx.width, fx.height);
        c.save();
        c.scale(side, 1);
        if (meteor)
          meteorTrail(c, -Math.abs(dx), -dy + height - 100, (p - release) / (contact - release), effect === 'ginka-arrow');
        else if (shot)
          projectile(
            c,
            -Math.max(18, Math.abs(dx) - 36),
            -dy + height - (ally ? 112 : 52),
            (p - release) / (contact - release),
            shot, motif, event.crit,
          );
        else if (motif==='lilia' || motif==='rosa' || motif==='fiona') {
          bladeTrail(c,motif,(p-.31)/.41,event.crit);
          if (motif==='fiona' && pose && ready) {
            // Keep the ripple on the moving shield, independent of the victim's recoil.
            const x = -Math.abs(dx)*(1-lunge*push)-7*Math.sin(windup*Math.PI);
            const y = -dy*(1-lunge*push)+height;
            shieldRipple(c,x,y,pose.direction,(p-.35)/.27,event.crit);
          }
        } else slash(c, (p - 0.31) / 0.41, color, !ally);
        if (finish && motif === 'serena' && after > 0 && after < .84) {
          // A few violet motes drift up from the spell's launch point.
          c.save();
          c.translate(-Math.abs(dx) + 47, -dy + height - 112);
          const fade = after / .84;
          for (let i = 0; i < 4; i++) {
            c.save();
            c.globalAlpha = Math.sin(Math.PI * Math.sqrt(fade)) * .85;
            c.translate(i * 8 + 13 * fade, 6 * Math.sin(i * 4) - (17 + 5 * i) * fade);
            flare(c, (7 - i) * (1 - fade), '#c392ff');
            c.restore();
          }
          c.restore();
        }
        if (struck) reaction?.glints(c, after);
        if (event.hit && struck) {
          // Let the first sparks open a little during hit stop.
          const spark = stop ? .1 * hold / stop + .9 * after : after;
          if(chief && !event.shield){
            c.save();
            c.translate(0,height);
            chiefWake(c,attacker.id,spark);
            c.restore();
          }
          if (motif && !event.shield) {
            flare(c, (event.crit ? 46 : 34)*(1-spark)**3+1, color);
            signature(c,motif,spark,event.crit);
          } else impact(c, spark, color, event.shield, event.crit);
          if (personal && !ally && target.dataset.unit==='fiona' && event.shield) shieldBloom(c,spark);
          if (effect === 'ginka-blade') silverBloom(c, spark, 132);
          if ((event.crit || event.shield) && spark < .68) {
            c.globalAlpha = .75 * (1 - spark / .68);
            c.strokeStyle = '#fff4bb';
            c.lineWidth = 4 * (1 - spark);
            c.beginPath();
            c.arc(0, 0, 18 + (event.crit ? 96 : 57) * ease(spark), 0, 2 * Math.PI);
            c.stroke();
          }
        }
        c.restore();
      },
    );
    if (event.defeated) finish?.settle();
  } finally {
    model.style.translate = victim.style.translate = victim.style.filter = '';
    reaction?.remove();
    attack?.remove();
    chain?.remove();
    response?.remove();
    model.style.rotate = '';
    model.style.scale = idle.style.visibility = '';
    sprite?.remove();
    if (figure) clearActionPose(figure);
    fx.remove();
  }
}
