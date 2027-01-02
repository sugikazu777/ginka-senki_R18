// Eight columns of square cells. The HD atlas changes density, never the pose or anchor.
export function validMonsterSheet(image: HTMLImageElement, rows: number) {
  const cell = image.naturalWidth / 8;
  return (cell === 224 || cell === 448) && image.naturalHeight === cell * rows;
}
