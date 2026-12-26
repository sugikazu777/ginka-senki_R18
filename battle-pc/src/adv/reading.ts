import './reading.css';

type Channel = 'voice' | 'effects' | 'ambience' | 'music';
export type Levels = Record<Channel, number>;
const masterLevels: Levels = {voice: 100, effects: 100, ambience: 100, music: 100};
const storyLevels: Levels = {voice: 100, effects: 100, ambience: 100, music: 100};
const labels: Record<Channel,string> = {voice:'セリフ', effects:'効果音', ambience:'環境音', music:'BGM'};

type Controls = {
  label: string;
  singleMix: boolean;
  replay: () => void;
  pause: (open: boolean) => void;
  volume: (levels: Levels) => void;
};

/** Use the player's original controls and text nodes so typing, cues and save indices stay in sync. */
export function installReading(root: HTMLElement, controls: Controls) {
  const find = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const levels = controls.singleMix ? masterLevels : storyLevels;
  const bar = find('.spatial-toolbar');
  const text = find('.spatial-dialogue');
  const frame = document.createElement('div');
  root.classList.add('reading-ui');
  frame.className = 'reading-frame';
  root.append(frame);
  frame.append(text, bar);
  const progress = bar.querySelector('span')!;
  progress.textContent = controls.label;
  const button = (id: string) => find<HTMLButtonElement>('[data-spatial='+id+']');
  button('back').textContent = '‹　戻る';
  button('view').textContent = '絵のみ';
  const replay = document.createElement('button');
  if (!controls.singleMix) {
    replay.textContent = '聴き直す';
    replay.disabled = true;
    replay.type = 'button';
    replay.dataset.spatial = 'listen';
    replay.onclick = () => { controls.replay(); root.focus(); };
    button('back').after(replay);
  }
  const volume = document.createElement('button');
  volume.textContent = '音量設定';
  volume.dataset.spatial = 'volume';
  bar.append(volume);
  const dialog = document.createElement('dialog');
  dialog.className = 'reading-mix';
  dialog.setAttribute('aria-label', '音量設定');
  dialog.innerHTML = '<header>音量設定<button aria-label="閉じる">×</button></header>';
  for (const key of Object.keys(labels) as Channel[]) {
    if (controls.singleMix && key !== 'music') continue;
    const label = controls.singleMix ? '全体' : labels[key];
    const row = document.createElement('label'), slider = document.createElement('input'), out = document.createElement('output');
    slider.type = 'range';
    slider.setAttribute('aria-label',label);
    slider.value = out.value = String(levels[key]);
    slider.oninput = () => {
      levels[key] = slider.valueAsNumber;
      out.value = slider.value;
      controls.volume(levels);
    };
    row.append(label, slider, out);
    dialog.append(row);
  }
  dialog.append('本編の音量を100として調整します。');
  root.append(dialog);
  controls.volume(levels);
  volume.onclick = () => { controls.pause(true); dialog.showModal(); };
  dialog.onkeydown = e => e.stopPropagation();
  dialog.onclose = () => { if (root.isConnected) { controls.pause(false); root.focus(); } };
  dialog.querySelector('button')!.onclick = () => dialog.close();
  root.addEventListener('keydown', e => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || root.querySelector('dialog[open], [role=dialog]:not([hidden]), .spatial-end:not([hidden])')) return;
    if (root.hasAttribute('data-art-view')) {
      if (e.code === 'KeyH') root.click();
      return;
    }
    const id = ({ArrowLeft:'back', KeyA:'auto', KeyL:'log', KeyH:'view', KeyR:'listen'} as Record<string,string>)[e.code];
    if (id && (id !== 'listen' || !controls.singleMix)) {
      e.preventDefault();
      button(id).click();
    }
  });
  return (line: string, count: string, title = false, voiced = false, label = controls.label) => {
    frame.classList.toggle('is-title', title);
    frame.classList.toggle('is-long', line.length > 77);
    frame.classList.toggle('is-speech', line.startsWith('「'));
    if (title) text.dataset.chapter = label.split('　')[0];
    progress.textContent = label + '　' + count;
    replay.disabled = !voiced;
  };
}
