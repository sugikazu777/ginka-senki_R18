import { attachIdleClip } from './idleClip';

// Pivot coordinates of the loose hair / trailing cloth in a 384 x 256 cell.
// Keep boots, weapon grips and the bow outside the moving part.
const rigs: Record<string, [number,number,number,number,number,number,number]> = {
  //          ↗    ↖    ↘    ↙   breath / breeze (ms), phase
  lilia:  [ 132, 260, 148, 244, 4480, 2850,  370 ],
  mina:   [ 124, 268, 143, 268, 3690, 2190, 2050 ],
  elis:   [ 138, 223, 140, 217, 5130, 3310, 3870 ],
  fiona:  [ 124, 266, 147, 248, 4970, 3070, 1550 ],
  rosa:   [ 138, 248, 136, 281, 4050, 2510, 3270 ],
  serena: [ 143, 224, 147, 250, 5380, 3620, 2660 ],
};

const ends = new WeakMap<HTMLCanvasElement,HTMLCanvasElement>();

export function dressIdle(figure: HTMLElement, id: string, frame: HTMLCanvasElement, facing = 'back-right') {
  const rig = rigs[id];
  if (!rig) return;
  const left = facing.endsWith('left');
  const pivot = rig[(facing.startsWith('front') ? 2 : 0) + Number(left)];
  const [, , , , breath, breeze, phase] = rig;
  // Keep the phase across selection / hover redraws, even when the DOM is rebuilt.
  const clock = Number(document.timeline.currentTime) + phase;
  const style = figure.style;
  style.setProperty('--breath', breath+'ms');
  style.setProperty('--wind', breeze+'ms');
  style.setProperty('--breath-offset', -(clock%breath)+'ms');
  style.setProperty('--wind-offset', -(clock%breeze)+'ms');
  style.setProperty('--hinge', pivot/384*100+'%');
  // Stop at the gap under the hair when a blade, shield or boot sits below it.
  const hem = id==='rosa' && facing==='front-left' ? 65
    : id==='lilia' && facing==='back-right' ? 75
    : id==='lilia' && facing==='front-right' ? 52
    : facing==='front-left' && (id==='lilia' || id==='fiona') ? 47 : 100;
  style.setProperty('--hem', hem+'%');
  figure.classList.add('breathing');
  figure.classList.toggle('trail-right', left);
  // The initial stance is the detailed canvas. Turned stances share their
  // existing atlas via CSS. Never redraw the detailed textures per tick.
  if (facing === 'back-right' && !figure.dataset.facing) {
    let end = ends.get(frame);
    if (!end) {
      end = document.createElement('canvas');
      end.className = 'flutter';
      end.width = frame.width;
      end.height = frame.height;
      end.getContext('2d')!.drawImage(frame,0,0);
      ends.set(frame,end);
    }
    figure.append(end);
  }
  attachIdleClip(figure, id, facing, phase);
}
