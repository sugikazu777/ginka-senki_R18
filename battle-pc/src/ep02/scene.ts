import type { ActorSpec, Beat, Cue, SpatialScene } from '../adv/spatial/types';
import { innArmoredStanding } from '../adv/data';
import { standingHeightRatio } from '../characterHeight';
import manuscript from '../../../docs/ep02-draft02/02_正式台本_第三稿.md?raw';
import { readThirdDraft, type Segment } from './script';
import {
  forest,
  morning,
  evening,
  tense,
  innEntranceMorning,
  sunset,
  figures,
  prop,
  soundFiles,
} from './art';
import openingDurations from '../../assets/audio/dialogue/ep02/duration.json';
const openingAudio = import.meta.glob('../../assets/audio/dialogue/ep02/*.wav', {
  eager: true, query: '?url', import: 'default',
}) as Record<string, string>;
export const script = readThirdDraft(manuscript);
export const titles = [
  '森の縁',
  '銀の小鹿亭から森へ',
  '倒木の奥',
  '狼の襲来',
  '森の帰り道',
  '銀の小鹿亭の裏軒',
];
const names: Record<string, string> = {
  elis: 'エリス',
  lilia: 'リリア',
  mina: 'ミーナ',
  lulu: 'ルル',
  elder: '森の小獣',
  kit: '小さな獣',
  w1: '野狼',
  w2: '野狼',
};
const cue = (action: Cue['action'], at = 0): Cue => ({ at, action });
const focus = (...ids: string[]) =>
  cue({ type: 'cameraFocus', ids, zoom: 1.17, duration: 750 });
const sound = (value: string) => cue({ type: 'sound', value });
const move = (id: string, x: number, y: number, duration = 550) =>
  cue({ type: 'move', id, x, y, duration });
const enter = (id: string, x: number, y: number) =>
  cue({ type: 'enter', id, from: { x: x + 7, y }, x, y, duration: 540 });
const layer = (id: string) => cue({ type: 'layer', id, visible: true });
const show = (id: string, state = 'shown') =>
  cue({ type: 'propState', id, state });
const mood = (level: number) => cue({ type: 'bgm', level });
const cues: Record<number, Cue[]> = {
  25: [sound('birds'), focus('elis', 'lulu'), show('basket')],
  37: [sound('lulu'), move('lulu', 57, 90, 450)],
  49: [show('basket'), cue({type: 'perform', id: 'elis', key: null}, 400)],
  55: [show('basket', 'gone'), mood(0.14)],
  65: [sound('lulu')],
  71: [
    show('tracks'),
    cue({type: 'perform', id: 'elis', key: 'gather'}),
    cue({ type: 'camera', x: 55, y: 73, zoom: 1.25, duration: 720 }),
  ],
  93: [enter('mina', 71, 85), sound('steps')],
  111: [layer('path'), move('lilia', 28, 88, 0), move('mina', 66, 85, 0), show('sprout')],
  121: [enter('elis', 49, 84)],
  161: [enter('lulu', 54, 87), sound('lulu')],
  181: [focus('elis'), mood(0.23)],
  201: [show('tracks'), focus('elis', 'lulu')],
  245: [sound('wind')],
  285: [show('basket'), enter('elder', 36, 77), enter('kit', 39, 79)],
  303: [focus('elis', 'elder')],
  347: [move('mina', 51, 85)],
  355: [sound('cloth'), mood(0.12)],
  361: [mood(0.52)],
  389: [mood(0.1)],
  393: [sound('growl')],
  415: [enter('w1', 16, 74)],
  421: [sound('bow'), enter('w2', 86, 72), focus('mina', 'w2')],
  427: [move('w1', 23, 81, 220), sound('blade'), focus('lilia', 'w1')],
  449: [focus('elis', 'lulu')],
  473: [sound('cloth')],
  483: [show('basket')],
  503: [mood(0.48), sound('birds')],
  535: [sound('steps')],
  549: [show('branches')],
  608: [layer('path'), show('basket'), focus('mina', 'elis')],
  636: [sound('steps')],
  656: [sound('steps')],
  666: [sound('cloth'), focus('elis', 'lilia')],
  686: [focus('elis'), mood(0.16)],
  690: [focus('mina', 'elis')],
  698: [cue({ type: 'exit', id: 'mina', x: 99, y: 82, duration: 540 })],
  704: [mood(0.47)],
  722: [enter('mina', 69, 85), sound('cup'), sound('lulu')],
  748: [show('sprout')],
  762: [sound('cup')],
  784: [
    cue({ type: 'exit', id: 'elis', x: 103, y: 85, duration: 860 }),
    cue({ type: 'exit', id: 'lulu', x: 101, y: 90, duration: 880 }),
    focus('mina', 'lilia'),
  ],
};
export function makeScene(
  n: number,
  healed: boolean,
  segment: Segment = 'story',
  wolves: string[] = ['w1', 'w2'],
): SpatialScene {
  const xs: Record<string, number> = {
    lilia: n === 2 ? 56 : 28,
    mina: 72,
    elis: n === 1 ? 49 : 51,
    lulu: n === 1 ? 60 : 58,
    elder: 37,
    kit: 40,
    w1: 16,
    w2: 86,
  };
  const ids =
    n === 1
      ? ['elis', 'lulu']
      : [
          'lilia',
          'elis',
          'mina',
          'lulu',
          ...([3, 4, 5].includes(n) ? ['elder', 'kit'] : []),
        ];
  if (n === 4) ids.push(...wolves);
  const actors: ActorSpec[] = ids.map((id) => ({
    id,
    name: names[id],
    avoidDialogue: id === 'elder' || id === 'kit',
    atlas: figures[id] ?? prop('wolf'),
    standingImage: figures[id] ?? prop('wolf'),
    x: xs[id],
    y: id === 'lulu' ? 91 : id === 'kit' ? 80 : id === 'elder' ? 78 : 88,
    height: id.startsWith('w')
      ? 20
      : id === 'lulu'
        ? 17
        : id === 'kit'
          ? 12
          : id === 'elder'
            ? 18
            : 67 * standingHeightRatio(id),
    facing: 'front',
    visible: !(
      (id.startsWith('w') && segment === 'story') ||
      (n === 2 && id !== 'lilia') ||
      (n === 3 && ['elder', 'kit'].includes(id))
    ),
  }));
  if (n === 6)
    for (const actor of actors.filter((a) =>
      ['lilia', 'elis', 'mina'].includes(a.id),
    )) {
      actor.performances = {
        seat: {
          atlas: prop(actor.id + '-seated'),
          frame: 0,
          sequence: { columns: 1, rows: 1, frames: 1, fps: 1 },
        },
      };
    }
  if (n === 3) {
    for (const a of actors) {
      const standing = innArmoredStanding[a.id];
      if (standing) a.atlas = a.standingImage = standing;
    }
  }
  const captain = actors.find((a) => a.id === 'lilia');
  if (healed && captain) captain.standingImage = prop('lilia-bandaged');
  const healer = actors.find((a) => a.id === 'elis')!;
  healer.performances = {
    ...healer.performances,
    gather: {
      atlas: prop('elis-gather'),
      frame: 0,
      sequence: { columns: 1, rows: 1, frames: 1, fps: 1 },
    },
  };
  if (n === 1 || n === 5 || segment === 'treatment')
    healer.initialPerformance = 'gather';
  const rows = script.filter(
    (l) =>
      l.scene === n &&
      l.segment === segment &&
      (!l.route || l.route === (healed ? 'A' : 'B')),
  );
  const beats: Beat[] = rows.map((l, i) => {
    const other = rows[i - 1]?.actor;
    const actions: Cue[] = [];
    if (other && other !== l.actor) {
      actions.push(
        cue({ type: 'lookAt', id: l.actor, target: other }),
        cue({ type: 'lookAt', id: other, target: l.actor }),
      );
    }
    if (/微笑|笑み|笑う/.test(l.direction))
      actions.push(cue({ type: 'expression', id: l.actor, value: 'smile' }));
    if (/驚|慌て|目を丸く/.test(l.direction))
      actions.push(cue({ type: 'react', id: l.actor, duration: 430 }));
    if (/膝|覗|頭を下げ|身を/.test(l.direction))
      actions.push(
        cue({ type: 'lean', id: l.actor, amount: 3, duration: 600 }),
      );
    actions.push(...(cues[l.source] ?? []));
    if (l.source === 666)
      actions.push(
        layer('eaves'),
        show('table'),
        show('chair1'),
        show('chair2'),
        move('elis', 49, 85, 0),
        move('lilia', 39, 88, 0),
        cue({ type: 'perform', id: 'lilia', key: 'seat' }),
      );
    if (l.source === 704)
      actions.push(
        cue({ type: 'perform', id: 'elis', key: 'seat' }),
        show('chair2', 'gone'),
      );
    if (l.source === 722)
      actions.push(
        enter('mina', 62, 88),
        show('chair3'),
        show('tea1'),
        show('tea2'),
        show('tea3'),
        show('teaSet'),
      );
    if (l.source === 513) actions.push(focus('elis', 'elder'));
    if (l.source === 535) actions.push(move('kit', 44, 79, 700));
    if (l.source === 549) actions.push(move('kit', 40, 79, 750));
    if (l.source === 562 || l.source === 579)
      actions.push(
        move('elis', healed ? 40 : 45, 87, 660),
        focus('lilia', 'elis'),
      );
    if (l.source === 457)
      actions.push(
        cue({ type: 'camera', x: 50, y: 50, zoom: 1, duration: 700 }),
      );
    if (l.source === 788)
      actions.push(
        cue({ type: 'camera', x: 52, y: 69, zoom: 1.14, duration: 1200 }),
      );

    if (n === 6 && l.source === 722)
      for (const id of ['elis', 'mina', 'lilia'])
        actions.push(cue({ type: 'perform', id, key: 'seat' }, 560));
    if (n === 6 && l.source === 784)
      actions.unshift(cue({ type: 'perform', id: 'elis', key: null }));

    if (l.source === 291 || l.source === 666)
      actions.push(cue({ type: 'perform', id: 'elis', key: 'gather' }));
    if ([55, 365, 676].includes(l.source))
      actions.push(cue({ type: 'perform', id: 'elis', key: null }));
    if (l.source === 608)
      for (const id of ['elder', 'kit'])
        actions.push(cue({ type: 'exit', id, x: 0, y: 78, duration: 350 }));
    const lead =
      l.source === 25 ? 1250 : l.source === 503
        ? 1750
        : l.source === 686
          ? 1450
          : [564, 586].includes(l.source)
            ? 780
            : 260;
    const id = 'ep02-' + l.source;
    const durationMs = openingDurations[id as keyof typeof openingDurations];
    const voice = durationMs ? {src: openingAudio['../../assets/audio/dialogue/ep02/' + id + '.wav'], durationMs} : undefined;
    return {
      id,
      voice,
      dialogue: i > 0 && other !== l.actor
        ? {mode: 'duo', retain: 'ep02-' + rows[i - 1].source}
        : undefined,
      speaker: l.actor,
      text: l.text,
      lead,
      duration: lead + (voice ? voice.durationMs + 350 : Math.max(1550, l.text.length * 90)),
      actions,
    };
  });
  if (segment === 'withdrawal')
    beats.push({
      id: 'withdraw',
      text: '',
      duration: 1250,
      timedCut: true,
      actions: wolves.map((id, i) =>
        cue({ type: 'exit', id, x: i ? 107 : -7, y: 64, duration: 850 }, 120),
      ),
    });
  if (segment === 'story' && (n === 4 || n === 6))
    beats.push({
      id: 'scene-out',
      text: '',
      duration: 1400,
      timedCut: true,
      actions: [cue({ type: 'fade', opacity: 1, duration: 730 }, 620)],
    });
  const props = ['basket', 'tracks', 'branches', 'sprout'].map((id, i) => ({
    id,
    src: prop(id),
    x: [54, 51, 39, 59][i],
    y: [85, 88, 80, 83][i],
    height: [12, 8, 15, 7][i],
    depth: 82,
    initialState: 'gone',
  }));
  if (n === 6)
    for (const [id, asset, x, y, height, depth] of [
      ['table', 'tea-table', 50, 96, 32, 91],
      ['chair1', 'chair', 38, 88, 28, 68],
      ['chair2', 'chair', 51, 88, 28, 68],
      ['chair3', 'chair', 63, 88, 28, 68],
      ['tea1', 'cup', 43, 74.5, 4.2, 94],
      ['tea2', 'cup', 51, 70.5, 4.2, 94],
      ['tea3', 'cup', 58, 74, 4.2, 94],
      ['teaSet', 'biscuits', 51, 76, 7.2, 94],
    ] as const)
      props.push({
        id,
        src: prop(asset),
        x,
        y,
        height,
        depth,
        initialState: 'gone',
      });
  return {
    title: titles[n - 1],
    background:
      n === 1
        ? prop('forest-edge')
        : n === 2
          ? innEntranceMorning
          : n === 6
            ? sunset
            : forest,
    music: n === 4 ? tense : n >= 5 ? evening : morning,
    musicMood: n === 4 ? 'tense' : 'warm',
    uiSound: true,
    actors,
    beats,
    props,
    soundFiles,
    layers: [
      { id: 'eaves', src: prop('eaves') },
      { id: 'path', src: n === 5 ? sunset : prop('forest-edge') },
    ],
  };
}
