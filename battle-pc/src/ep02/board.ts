import { paintGrid } from './grid';
import { CELL_X, CELL_Y, screen } from '../s01/projection';
import { key, type Pos } from '../s01/data';
import { unitImages } from '../s01/art';
import { forest, prop } from './art';
import { HollowBattle, hollow, RULES } from './battle';

// Silhouettes traced against the unlettered background, in 640×303 art coordinates.
// Mask units behind the near edges while leaving grid diagnostics and HP readable.
const foregroundMasks =
  '<defs><mask id="hollow-root" maskUnits="userSpaceOnUse" x="0" y="0" width="1800" height="850"><rect width="1800" height="850" fill="white"/><path transform="scale(2.8125 2.8053)" d="M90 127 L137 94 L163 95 L212 109 L250 131 L282 145 L306 148 L298 154 L331 172 L313 173 L341 185 L333 188 L346 201 L324 198 L323 211 L300 196 L276 187 L250 171 L223 159 L204 143 L171 136 L155 138 L143 150 L132 166 L116 183 L107 184 L113 152 Z" fill="black"/></mask><mask id="hollow-rock" maskUnits="userSpaceOnUse" x="0" y="0" width="1800" height="850"><rect width="1800" height="850" fill="white"/><path transform="scale(2.8125 2.8053)" d="M405 201 L416 179 L433 174 L459 175 L474 164 L503 169 L526 174 L548 173 L560 187 L566 209 L550 224 L520 231 L505 246 L480 248 L470 265 L440 264 L428 250 L403 255 L413 231 L398 229 Z" fill="black"/></mask></defs>';
export function drawBattle(
  host: HTMLElement,
  game: HollowBattle,
  diagnostic: boolean,
  onCell: (p: Pos) => void,
  command: (action: string) => void,
) {
  const selected = game.selected;
  const moves =
    selected && game.canAct(selected) && !game.pendingMove
      ? game.range(selected)
      : new Map();
  const targets =
    selected && game.canAct(selected)
      ? [...game.targets(selected), ...game.targets(selected, true)]
      : [];
  const cells = game.map
    .map((t) => {
      const { x, y } = screen(t);
      const k = key(t);
      const occupied = game.occupied(t);
      const cls = [
        !t.walk ? 'blocked' : '',
        moves.has(k) ? 'reachable' : '',
        key(hollow) === k ? 'haven' : '',
        selected && key(selected) === k ? 'selected' : '',
        occupied && targets.includes(occupied) ? 'target' : '',
      ].join(' ');
      return (
        '<g class="cell ' +
        cls +
        '" data-cell="' +
        k +
        '" role="button" tabindex="' +
        (t.walk ? '0' : '-1') +
        '" aria-label="' +
        (occupied?.name ?? (key(hollow) === k ? '守る窪み' : 'マス')) +
        ' ' +
        k +
        '"><polygon points="' +
        [
          [x, y - CELL_Y],
          [x + CELL_X, y],
          [x, y + CELL_Y],
          [x - CELL_X, y],
        ]
          .map((v) => v.join(','))
          .join(' ') +
        '"/>' +
        (diagnostic
          ? '<text x="' +
            x +
            '" y="' +
            y +
            '">' +
            k +
            (t.walk ? '' : ' ×') +
            ' h' +
            t.h +
            '</text>'
          : '') +
        '</g>'
      );
    })
    .join('');
  const actors = game.units
    .filter((u) => u.hp > 0)
    .sort((a, b) => screen(a).y - screen(b).y)
    .map((u) => {
      const { x, y } = screen(u);
      const mask =
        x < 985 && y < 585
          ? 'hollow-root'
          : x > 1095 && y < 735
            ? 'hollow-rock'
            : '';
      const src = u.team === 'enemy' ? prop('wolf') : unitImages[u.id];
      return (
        '<g class="unit" data-unit="' +
        u.id +
        '"><image ' +
        (mask ? 'mask="url(#' + mask + ')" ' : '') +
        'href="' +
        src +
        '" x="' +
        (x - 74) +
        '" y="' +
        (y - 127) +
        '" width="148" height="128" preserveAspectRatio="xMidYMax meet"/><rect x="' +
        (x - 23) +
        '" y="' +
        (y + 1) +
        '" width="46" height="6" rx="3" fill="#232622"/><rect x="' +
        (x - 22) +
        '" y="' +
        (y + 2) +
        '" width="' +
        (44 * u.hp) / u.maxHp +
        '" height="4" rx="2" fill="' +
        (u.team === 'ally' ? '#a6df89' : '#ed8a76') +
        '"/></g>'
      );
    })
    .join('');
  const den = screen(hollow);
  const result = game.outcome;
  host.innerHTML =
    '<div class="defense" style="--map:url(' +
    forest +
    ')"><canvas class="grid-layer" aria-hidden="true"></canvas><svg viewBox="0 0 1800 850" aria-label="倒木の窪み 戦術マップ" >' +
    foregroundMasks +
    cells +
    '<g class="wildlife"><image href="' +
    prop('elder') +
    '" x="' +
    (den.x - 66) +
    '" y="' +
    (den.y - 65) +
    '" width="65" height="47"/><image href="' +
    prop('kit') +
    '" x="' +
    (den.x - 13) +
    '" y="' +
    (den.y - 45) +
    '" width="38" height="33"/><image href="' +
    prop('lulu') +
    '" x="' +
    (den.x + 21) +
    '" y="' +
    (den.y - 49) +
    '" width="39" height="38"/></g>' +
    actors +
    '</svg><header><strong>倒木の窪み・防衛戦</strong><span>第 ' +
    game.round +
    ' / ' +
    RULES.turns +
    ' ターン</span></header><aside>4ターン防衛、または野狼2頭を退ける<br>窪みへの侵入・味方の戦闘不能で敗北</aside><footer><div><b>' +
    (selected
      ? selected.name + '　HP ' + selected.hp + ' / ' + selected.maxHp
      : '味方を選択') +
    '</b><p aria-live="polite">' +
    (selected?.id === 'elis' && game.herbs && game.canAct(selected)
      ? '薬草手当て：隣の傷ついた味方を選択（残り1回）'
      : game.log.at(-1)) +
    '</p></div><div class="commands">' +
    (result
      ? '<button data-action="result">' +
        (game.phase === 'defeat' ? '再挑戦' : '戦闘後へ') +
        '</button>'
      : '<button data-action="undo" ' +
        (!game.pendingMove ? 'disabled' : '') +
        '>移動を戻す</button><button data-action="wait" ' +
        (!game.canAct(selected) ? 'disabled' : '') +
        '>待機</button><button data-action="end">フェイズ終了</button>') +
    '<button data-action="diag">地形表示</button><button data-action="sound">音：入</button><button data-action="close">中断</button></div></footer></div>';
  void paintGrid(host, game);
  host.querySelectorAll<SVGGElement>('[data-cell]').forEach((el) => {
    const click = () => {
      const [x, y] = el.dataset.cell!.split(',').map(Number);
      onCell({ x, y });
    };
    el.onclick = click;
    el.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        click();
      }
    };
  });
  for (const el of Array.from(
    host.querySelectorAll<HTMLButtonElement>('[data-action]'),
  ))
    el.onclick = () => command(el.dataset.action!);
}
