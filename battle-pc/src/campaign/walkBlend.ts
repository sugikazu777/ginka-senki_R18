// Freeze only the outgoing pose, never the HP gauge, shadows or tile effects.
// Each layer travels with the piece, so a turn cannot leave a trail on the map.
export function lastPose(piece: HTMLElement, surface: HTMLCanvasElement) {
  const frame = document.createElement('span');
  frame.className = 'stride-frame';
  frame.setAttribute('aria-hidden','true');
  if (piece.classList.contains('walking')) {
    // The live canvas is centred with translateX(-50%). The wrapper already
    // centres its child, so copying the inline transform would shift it twice.
    const copy = document.createElement('canvas');
    copy.width = surface.width;
    copy.height = surface.height;
    frame.style.transform = surface.style.transform;
    const ctx = copy.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(surface,0,0);
    frame.append(copy);
    return frame;
  }

  const selection = piece.querySelector<HTMLElement>('.selection-pose');
  const body = piece.querySelector<HTMLElement>('.map-figure');
  const turn = piece.querySelector<HTMLElement>('.turned-ally.facing-stance');
  const idle = piece.querySelector<HTMLElement>('.idle-clip');
  const wound = piece.querySelector<HTMLElement>('.wound-clip');
  const source = selection && Number(getComputedStyle(selection).opacity) > .5 ? selection
    : turn ?? (wound && getComputedStyle(wound).display !== 'none' ? wound
      : idle && getComputedStyle(idle).display !== 'none' ? idle : body);
  if (!source) return;
  const style = getComputedStyle(source);
  if (style.backgroundImage === 'none') return;
  const still = document.createElement('span');
  still.style.backgroundImage = style.backgroundImage;
  still.style.backgroundPosition = style.backgroundPosition;
  still.style.backgroundSize = style.backgroundSize;
  if (source === selection) still.className = 'selection-pose';
  if (source === idle) {
    still.style.left = idle.style.left;
    still.style.width = '66.66667%';
  }
  frame.append(still);
  return frame;
}

export function blendStride(piece: HTMLElement, frame: HTMLElement | undefined, into: HTMLElement, ms: number) {
  if (!frame) return;
  piece.insertBefore(frame,piece.querySelector('.map-hp'));
  frame.animate([{opacity:1},{opacity:1,offset:.23},{opacity:0}],{duration:ms,fill:'forwards'}).onfinish=()=>frame.remove();
  into.animate([{opacity:0},{opacity:1,offset:.72},{opacity:1}],{duration:ms});
}

// Called after the normal board redraw. Do not await the weight settling:
// a command, a different selection or an undo can interrupt it immediately.
export function settleStride(piece: HTMLElement, frame: HTMLElement | undefined, side: number, shield: boolean) {
  const body = piece.querySelector<HTMLElement>('.map-figure');
  if (!body) return;
  blendStride(piece,frame,body,shield ? 110 : 90);
  body.animate([
    {transform:'translateX(-50%)'},
    {transform:`translateX(-50%) rotate(${side*(shield ? 1.5 : 2)}deg) scaleY(${shield ? .967 : .979})`,offset:.28},
    {transform:`translateX(-50%) rotate(${-side*.45}deg)`,offset:.74},
    {transform:'translateX(-50%)'},
  ],{duration:shield ? 270 : 210,easing:'ease-out'});
}
