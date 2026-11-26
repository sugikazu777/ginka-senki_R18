/** Relative standing height, measured from crown to sole with equipment excluded. */
const standingRatios: Record<string, number> = {
  lilia: 1, mina: 1, elis: 0.95, fiona: 1.05, serena: 0.975, celia: 1.05,
};

export function standingHeightRatio(id: string): number {
  return standingRatios[id] ?? 1;
}
