// A battle-local bus leaves the saved music level and the audio clock intact.
const outputs = new WeakMap<AudioContext, GainNode>();
export function fieldOutput(ctx: AudioContext) {
  let bus = outputs.get(ctx);
  if (!bus) {
    bus = ctx.createGain();
    bus.connect(ctx.destination);
    outputs.set(ctx, bus);
  }
  return bus;
}
