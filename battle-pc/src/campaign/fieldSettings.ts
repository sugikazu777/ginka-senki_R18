// 戦場の表示設定は全話で共有し、セーブデータとは別に保存する。
export function bindFieldSettings(settings: HTMLElement, board: HTMLElement) {
  const gridOpacity = settings.querySelector<HTMLInputElement>('#grid-opacity')!;
  const gridValue = settings.querySelector<HTMLOutputElement>('#grid-value')!;
  const gridReset = settings.querySelector<HTMLButtonElement>('#grid-reset')!;
  const gridKey = 'ginka.battle.gridStrength';
  function paintGrid() {
    const value = gridOpacity.valueAsNumber;
    const label = value ? String(value) : '非表示';
    // 50 is the original 1px grid. Above 75 the stroke is opaque, so increase its width.
    const opacity = value <= 50 ? value * 0.013 : Math.min(1, 0.65 + (value - 50) * 0.014);
    const width = 1 + Math.max(0, value - 75) / 25;
    gridValue.value = label;
    gridOpacity.setAttribute('aria-valuetext', label);
    // Only the neutral diamond stroke changes. Tactical highlights are separate.
    board.style.setProperty('--grid-lines', value === 0 ? 'none' :
      `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'%3E%3Cpath d='M50 0L100 50 50 100 0 50Z' fill='none' stroke='%23b5c9c7' stroke-width='${width}' stroke-opacity='${opacity.toFixed(3)}' vector-effect='non-scaling-stroke'/%3E%3C/svg%3E")`);
  }
  try {
    const saved = localStorage.getItem(gridKey);
    if (saved && Number.isFinite(Number(saved))) {
      gridOpacity.valueAsNumber = Number(saved);
    } else {
      const legacy = localStorage.getItem('ginka.battle.gridOpacity');
      if (legacy && Number.isFinite(Number(legacy))) {
        const old = Number(legacy);
        gridOpacity.valueAsNumber = old <= 65 ? old / 1.3 : 50 + (old - 65) / 1.4;
      }
    }
  } catch { /* Storage may be disabled. Keep the default for this battle. */ }
  paintGrid();
  function setGridOpacity() {
    paintGrid();
    try { localStorage.setItem(gridKey, gridOpacity.value); } catch { /* Session only. */ }
  }
  gridOpacity.oninput = setGridOpacity;
  gridReset.onclick = () => {
    gridOpacity.value = gridOpacity.defaultValue;
    setGridOpacity();
  };
}
