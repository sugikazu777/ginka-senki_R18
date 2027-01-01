// 自動テスト: node tools/test.js [原本のフォルダ]
// プリセットの検証、戦闘ルールの切り替え、加入順、固定成長、シード再現性を確認する。
// 原本のフォルダ(例: ..)を渡すと、orig_fable が原本と一致するかも確認する。
const path = require('path');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
for (const f of ['data', 'config', 'core', 'lab']) require(path.join(root, 'js', f + '.js'));
const S = globalThis.SRPG, C = S.core, K = S.Config, L = S.lab;
let pass = 0, fail = 0;
const ok = (cond, name, detail) => { if (cond) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  NG  ' + name + (detail !== undefined ? '  → ' + JSON.stringify(detail) : '')); } };
const use = (preset, edit) => { const c = K.preset(preset); if (edit) edit(c); return K.apply(c); };
const unit = (st, id) => st.units.find((u) => u.uid === id || u.id === id);
const sim = (...a) => execFileSync(process.execPath, [path.join(__dirname, 'sim.js'), ...a], { maxBuffer: 1 << 28 }).toString();

console.log('プリセット');
for (const n of Object.keys(K.PRESETS)) { const v = K.validate(K.preset(n)); ok(v.ok, `${n} が検証を通る`, v.errors); }
ok(JSON.stringify(K.validate(K.validate(K.preset('ginka_base')).cfg).cfg) === JSON.stringify(K.validate(K.preset('ginka_base')).cfg), '検証は何度通しても同じ結果(保存→再読込で変化しない)');
ok(!K.validate({ schema: 99, chars: {} }).ok, '新しすぎる schema は拒否');
ok(!K.validate((() => { const c = K.preset('ginka_base'); c.chars.mina.range = [3, 2]; return c; })()).ok, '射程の最小>最大は拒否');
ok(!K.validate((() => { const c = K.preset('ginka_base'); c.stages[0].players.lilia = [0, 0]; c.stages[0].players.mina = [0, 0]; return c; })()).ok, '初期位置の重複は拒否');
ok(!K.validate((() => { const c = K.preset('ginka_base'); c.stages[3].players.lilia = [6, 0]; return c; })()).ok, '進入できない地形への配置は拒否');

console.log('加入順と章別編成(ginka_base)');
use('ginka_base');
const expectJoin = [['lilia', 'mina'], ['lilia', 'mina', 'eris'], ['lilia', 'mina', 'eris', 'fiona'], ['lilia', 'mina', 'eris', 'fiona', 'serena'], ['lilia', 'mina', 'eris', 'fiona', 'serena', 'celia'], ['lilia', 'mina', 'eris', 'fiona', 'serena', 'celia']];
{
  const roster = [];
  expectJoin.forEach((ids, i) => {
    C.joinRoster(roster, i);
    const st = C.createBattle(i, roster, 1), got = st.units.filter((u) => u.team === 'player').map((u) => u.uid);
    ok(JSON.stringify(got) === JSON.stringify(ids), `第${i + 1}話(通し)の出撃: ${ids.length}人`, got);
    ok(JSON.stringify(C.standardRoster(i).map((r) => r.id)) === JSON.stringify(ids), `第${i + 1}話(章別テスト)の標準ロスター`);
  });
  const full = S.CHAR_ORDER.map((id) => C.newRosterEntry(id));
  ok(C.createBattle(0, full, 1).units.filter((u) => u.team === 'player').length === 2, '未加入キャラをロスターに入れても第1話には出撃しない');
  const names = { lilia: 'リリア', mina: 'ミーナ', eris: 'エリス', fiona: 'フィオナ', serena: 'セレナ', celia: 'セリア' };
  ok(Object.entries(names).every(([id, n]) => S.CHARS[id].name === n), '六人の名前とID');
  ok(S.CHARS.fiona.armor && S.CHARS.fiona.passive.id === 'shield' && S.CHARS.eris.weapons[0].type === 'staff', 'fiona は盾役、eris は回復役(原版 fiona と混同していない)');
  ok(S.CHARS.mina.weapons[0].type === 'bow' && S.CHARS.serena.weapons[0].magic && S.CHARS.celia.mov === 6 && S.CHARS.lilia.lord, '役割(弓・魔法・高速剣士・主人公)');
}

console.log('戦闘ルール');
{
  const fc = (edit, a, d, stage, dist) => { use('ginka_base', edit); const st = C.createBattle(stage || 4, C.standardRoster(stage || 4), 1); const A = unit(st, a), D = unit(st, d); return C.forecast(st, A, D, D.x - (dist || 1), D.y); };
  let f = fc(null, 'lilia', 'soldier'); const baseHit = f.a.hit;
  f = fc((c) => { c.rules.playerSureHit = true; }, 'lilia', 'soldier'); ok(f.a.hit === 100 && f.d.hit < 100, '味方必中: 味方100%、敵は変わらない', [f.a.hit, f.d.hit, baseHit]);
  f = fc((c) => { c.rules.playerEvade = false; }, 'lilia', 'soldier'); ok(f.d.hit === 100 && f.a.hit === baseHit, '味方回避OFF: 敵の攻撃が100%');
  f = fc((c) => { c.rules.enemyCrit = false; c.rules.playerCrit = false; }, 'celia', 'merc'); ok(f.a.crit === 0 && f.d.crit === 0, '必殺OFF');
  f = fc(null, 'celia', 'armor'); ok(f.a.double === true, '原版: 速さ差4以上で追撃', f.a);
  f = fc((c) => { c.rules.doubleMode = 'none'; }, 'celia', 'armor'); ok(!f.a.double, '二回攻撃なし');
  f = fc((c) => { c.rules.playerDouble = false; }, 'celia', 'armor'); ok(!f.a.double, '味方の追撃OFF');
  f = fc((c) => { c.rules.doubleSpd = 99; }, 'celia', 'armor'); ok(!f.a.double, '追撃条件を変更');
  f = fc(null, 'armor', 'celia'); ok(f.d && f.d.double === true, '原版: 反撃側も追撃する');
  f = fc((c) => { c.rules.doubleMode = 'active'; }, 'armor', 'celia'); ok(f.d && f.d.double === false, '能動のみ: 反撃側は追撃しない');
  f = fc((c) => { c.rules.doubleMode = 'active'; }, 'celia', 'armor'); ok(f.a.double === true, '能動のみ: 仕掛けた側は追撃する');
  const t1 = fc(null, 'lilia', 'soldier'), t0 = fc((c) => { c.rules.triangle = false; }, 'lilia', 'soldier'); ok(t1.a.tri === -1 && t0.a.tri === 0 && t0.a.dmg === t1.a.dmg + 1, '三すくみOFF', [t1.a, t0.a]);
  const c1 = fc(null, 'celia', 'armor'), c2 = fc((c) => { c.rules.critMult = 2; }, 'celia', 'armor'), c3 = fc((c) => { c.rules.critOrder = 'before'; }, 'celia', 'armor');
  ok(c1.a.critDmg === c1.a.dmg * 3 && c2.a.critDmg === c1.a.dmg * 2 && c3.a.critDmg > c1.a.critDmg, '必殺倍率・計算順', [c1.a.dmg, c1.a.critDmg, c2.a.critDmg, c3.a.critDmg]);
  // 射程: 能動と反撃は独立。敵の武器は変わらない
  f = fc(null, 'archer', 'mina', 4, 2); ok(!!f.d, 'ミーナは距離2で反撃できる(原版)');
  f = fc((c) => { c.chars.mina.range = [1, 3]; c.chars.mina.counter = [2, 2]; }, 'soldier', 'mina', 4, 1); ok(f.d === null, '能動射程1-3・反撃射程2: 距離1では反撃しない');
  use('ginka_base', (c) => { c.chars.mina.range = [2, 3]; });
  { const st = C.createBattle(4, C.standardRoster(4), 1); const m = unit(st, 'mina'), ar = unit(st, 'archer'); ok(m.weapon.rmax === 3 && m.weapon.crmax === 2 && ar.weapon.rmin === 2 && ar.weapon.rmax === 2, 'ミーナの射程を変えても敵の弓兵は 2-2 のまま'); }
  use('ginka_base', (c) => { c.rules.autoWeapon = false; }); ok(unit(C.createBattle(5, C.standardRoster(5), 1), 'lilia').weapon.name === '鉄の剣', '自動武器更新OFF');
  use('ginka_base', (c) => { c.rules.potionCount = [0, 1, 2, 3, 4, 5]; c.rules.potionHeal = 7; });
  { const st = C.createBattle(1, C.standardRoster(1), 1), u = unit(st, 'lilia'); u.hp = 1; ok(u.potions === 1 && C.usePotion(st, u) === 7, '傷薬の章別所持数と回復量'); }
  use('ginka_base'); { const st = C.createBattle(1, C.standardRoster(1), 1), l = unit(st, 'lilia'), e = unit(st, 'eris'); l.hp = 5; l.x = e.x + 1; l.y = e.y; ok(C.startPhase(st, 'player').length === 1 && l.hp === 8, '回復パッシブON'); }
  use('ginka_base', (c) => { c.rules.healPassive = false; }); { const st = C.createBattle(1, C.standardRoster(1), 1), l = unit(st, 'lilia'), e = unit(st, 'eris'); l.hp = 5; l.x = e.x + 1; l.y = e.y; ok(C.startPhase(st, 'player').length === 0, '回復パッシブOFF'); }
  const shieldCount = (on) => { use('ginka_base', (c) => { c.rules.shieldPassive = on; }); const st = C.createBattle(2, C.standardRoster(2), 5); let n = 0; for (let i = 0; i < 60; i++) { const fi = unit(st, 'fiona'), s = unit(st, 'soldier'); fi.hp = fi.maxhp; s.hp = s.maxhp; s.alive = fi.alive = true; n += C.resolveCombat(st, s, fi).events.filter((e) => e.shield).length; } return n; };
  ok(shieldCount(true) > 0 && shieldCount(false) === 0, '盾パッシブON/OFF');
  use('ginka_base'); { const st = C.createBattle(1, C.standardRoster(1), 1); unit(st, 'lilia').alive = false; ok(C.outcome(st) === 'lose', '敗北条件: 主人公離脱'); }
  use('ginka_base', (c) => { c.rules.lose = 'all'; }); { const st = C.createBattle(1, C.standardRoster(1), 1); unit(st, 'lilia').alive = false; const a = C.outcome(st); st.units.forEach((u) => { if (u.team === 'player') u.alive = false; }); ok(a === null && C.outcome(st) === 'lose', '敗北条件: 味方全員戦闘不能'); }
}

console.log('経験値・成長');
{
  use('ginka_base', (c) => { c.rules.growth = 'fixed'; });
  const c = S.CHARS.celia; // 基準Lv3、加入Lv8
  const r = C.newRosterEntry('celia');
  ok(r.lv === 8 && r.maxhp === c.base[0] + Math.floor(c.grow[0] * 5 / 100), '加入時の能力値 = 基準値 + 固定成長(Lv差ぶん)を1回だけ加算', r);
  const st = C.createBattle(4, C.standardRoster(4), 1), u = unit(st, 'celia'); C.addExp(u, 300, st.rng, st); // Lv8→11
  const at11 = C.statsAt('celia', 11);
  ok(u.lv === 11 && S.STAT_KEYS.every((k, i) => u[k] === at11[i]), '固定成長: レベルアップ後の能力値が statsAt(Lv) と一致(二重加算なし)', [S.STAT_KEYS.map((k) => u[k]), at11]);
  use('ginka_base', (cfg) => { cfg.exp.activeRate = 100; cfg.exp.counterRate = 50; });
  const p = { lv: 5 }, e = { lv: 5 };
  ok(C.expFor(p, e, true, true, true) === 40 && C.expFor(p, e, true, true, false) === 20 && C.expFor(p, e, true, false, true) === 12 && C.expFor(p, e, false, false, true) === 1, '経験値: 撃破40・命中12・空振り1、反撃時の配分50%');
  use('ginka_base', (cfg) => { cfg.exp.killLvCoef = 0; cfg.exp.hitLvCoef = 0; });
  ok(C.expFor({ lv: 1 }, { lv: 10 }, true, true, true) === 40, 'レベル差補正を0にできる');
}

console.log('ログと集計');
{
  use('ginka_base');
  const st = C.createBattle(1, C.standardRoster(1), 3); L.begin(st, C.standardRoster(1), 'test');
  const l = unit(st, 'lilia'), m = unit(st, 'merc'); m.x = l.x + 1; m.y = l.y;
  C.resolveCombat(st, l, m); C.endAction(st, l, 'attack', false); C.endAction(st, unit(st, 'mina'), 'wait', true);
  C.startPhase(st, 'enemy');
  const s = L.aggregate(st).perChar;
  ok(s.lilia.activeAttacks === 1 && s.lilia.opportunities === 1 && s.mina.moveOnly === 1 && s.eris.fullWait === 1 && s.eris.opportunities === 1, '能動攻撃・移動のみ・完全待機の集計', s);
  ok(Object.keys(s).length === 3, '未加入キャラは集計に含めない');
  const rv = L.review(st);
  ok(['appVersion', 'schema', 'preset', 'config', 'stage', 'seed', 'startRoster', 'endRoster', 'log', 'summary'].every((k) => rv[k] !== undefined), 'レビュー用データに必要な項目がそろっている');
  ok(K.validate(JSON.parse(JSON.stringify(rv))).ok, 'レビュー用データをそのまま設定として読み込める');
}

console.log('フィオナのZOC・エリスの自己回復');
{
  const key = C.key;
  // 半径3マスがすべて平地の場所を探し、フィオナ・リリア・敵1体だけを残した盤面を作る
  const board = (edit, enemyDx, enemyDy) => {
    use('ginka_base', edit);
    const st = C.createBattle(4, C.standardRoster(4), 1);
    let o = null;
    for (let y = 0; y < st.h && !o; y++) for (let x = 0; x < st.w && !o; x++) {
      let good = true;
      for (let dy = -3; dy <= 3 && good; dy++) for (let dx = -3; dx <= 3 && good; dx++) if (Math.abs(dx) + Math.abs(dy) <= 3 && C.terrain(st, x + dx, y + dy).cost !== 1) good = false;
      if (good) o = { x, y };
    }
    const f = unit(st, 'fiona'), l = unit(st, 'lilia'), e = unit(st, 'soldier');
    for (const u of st.units) if (u !== f && u !== l && u !== e) u.alive = false;
    f.x = o.x; f.y = o.y; l.x = o.x - 2; l.y = o.y + 1; e.x = o.x + enemyDx; e.y = o.y + enemyDy; e.mov = 5;
    return { st, f, l, e, o };
  };
  const on = (c) => { c.rules.fionaZoc = true; }, off = (c) => { c.rules.fionaZoc = false; };
  const old = K.preset('ginka_base'); delete old.rules.fionaZoc; delete old.rules.selfHeal; for (const id of Object.keys(old.chars)) delete old.chars[id].zoc;
  const v = K.validate(old);
  ok(v.ok && v.cfg.rules.fionaZoc === false && v.cfg.rules.selfHeal === false, '旧JSON(項目なし)は fionaZoc / selfHeal とも false');
  ok(v.cfg.chars.fiona.zoc === true && Object.keys(v.cfg.chars).filter((id) => v.cfg.chars[id].zoc).length === 1, '旧JSONでもZOCの持ち主は盾役の fiona だけ(eris ではない)');
  ok(K.preset('ginka_base').rules.fionaZoc && K.preset('ginka_patch_v1').rules.selfHeal && !K.preset('orig_fable').rules.fionaZoc && !K.preset('orig_fable').rules.selfHeal, 'ginka 系プリセットは ON、orig_fable は OFF');
  ok(!K.validate((() => { const c = K.preset('ginka_base'); c.rules.fionaZoc = 'yes'; return c; })()).ok, 'fionaZoc に true/false 以外は拒否');

  let b = board(on, 3, 0);
  const zoc = C.zocTiles(b.st, 'enemy');
  ok(zoc.size === 4 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => zoc.has(key(b.o.x + dx, b.o.y + dy))), 'ZOCはフィオナの上下左右4マス');
  ok(C.zocTiles(b.st, 'player').size === 0, '味方の移動にはZOCがかからない');
  let reach = C.reachable(b.st, b.e);
  const startK = key(b.e.x, b.e.y);
  ok([...zoc].some((k) => reach.has(k)), '敵はZOCマスへ進入できる');
  ok([...reach.values()].every((n) => !n.prev || n.prev === startK || !zoc.has(n.prev)), 'ZOCマスに入ったらその先へは進めない(移動終了)');
  // ルールは S.CFG(全体で1つ)を見るので、ON の盤面での計算を済ませてから OFF の盤面を作る
  const threatOn = C.threatTiles(b.st, b.e), plan = C.planEnemy(b.st, Object.assign(b.e, { ai: 'charge' }));
  const offB = board(off, 3, 0), reachOff = C.reachable(offB.st, offB.e), threatOff = C.threatTiles(offB.st, offB.e);
  ok(reach.size < reachOff.size && reachOff.has(key(offB.o.x - 1, offB.o.y + 1)) && !reach.has(key(b.o.x - 1, b.o.y + 1)), 'OFFなら通り抜けられるマスに、ONでは届かない', [reach.size, reachOff.size]);
  ok(threatOn.has(key(b.f.x, b.f.y)), 'ZOCで止まった後も攻撃はできる(フィオナが攻撃範囲に入る)');
  ok(!threatOn.has(key(b.l.x, b.l.y)) && threatOff.has(key(offB.l.x, offB.l.y)), '危険範囲にも反映(ZOCの奥のリリアは範囲外になる)');
  ok(plan.path.length > 1 && plan.path.slice(1, -1).every((p) => !zoc.has(key(p.x, p.y))), '敵AIの移動経路はZOCマスを通過しない', plan.path);
  ok(zoc.has(key(plan.x, plan.y)) && plan.target === b.f, '敵AIはZOCマスで止まり、そこからフィオナを攻撃する', [plan.x, plan.y, plan.target && plan.target.uid]);
  // ZOC内からの移動開始
  b = board(on, 1, 0); reach = C.reachable(b.st, b.e);
  ok(reach.has(key(b.o.x + 3, b.o.y)) && reach.has(key(b.o.x + 2, b.o.y + 1)), 'ZOC内から動き始める敵は離脱できる');
  ok(reach.has(key(b.o.x, b.o.y + 1)) === false || [...reach.values()].every((n) => n.prev !== key(b.o.x, b.o.y + 1)), 'ZOC内から別のZOCマスへ入るとそこで移動終了');
  // 戦闘不能で消える
  b = board(on, 3, 0); b.f.alive = false;
  ok(C.zocTiles(b.st, 'enemy').size === 0 && C.reachable(b.st, b.e).size === (() => { const x = board(off, 3, 0); x.f.alive = false; return C.reachable(x.st, x.e).size; })(), 'フィオナが戦闘不能になるとZOCは消える');
  b = board(on, 3, 0); const lr = C.reachable(b.st, b.l).size; const lo = board(off, 3, 0);
  ok(lr === C.reachable(lo.st, lo.l).size, '味方の移動範囲はON/OFFで変わらない');

  // 自己回復
  const heal = (self) => { use('ginka_base', (c) => { c.rules.selfHeal = self; }); const st = C.createBattle(1, C.standardRoster(1), 1); L.begin(st, C.standardRoster(1), 'test'); return { st, e: unit(st, 'eris'), l: unit(st, 'lilia') }; };
  let h = heal(true);
  ok(!C.healTargets(h.st, h.e).includes(h.e), '自己回復ON: HPが満タンなら自分は対象外');
  h.e.hp = 3;
  ok(C.healTargets(h.st, h.e).includes(h.e), '自己回復ON: HPが減っていれば自分を選べる');
  h.l.hp = 3; h.l.x = h.e.x + 1; h.l.y = h.e.y;
  const hl = heal(true); hl.l.hp = 3; hl.l.x = hl.e.x + 1; hl.l.y = hl.e.y;
  const expBefore = h.e.exp, rs = C.doHeal(h.st, h.e, h.e), ro = C.doHeal(hl.st, hl.e, hl.l);
  ok(rs.amt === Math.min(C.healAmount(h.e), h.e.maxhp - 3) && h.e.hp === 3 + rs.amt, '自己回復の回復量は通常の回復と同じ式', rs.amt);
  ok(rs.exp.amt === ro.exp.amt && rs.exp.amt === S.CFG.exp.heal && (h.e.exp !== expBefore || rs.exp.ups.length > 0), '自己回復の経験値は通常の回復と同じ');
  C.endAction(h.st, h.e, 'heal', false);
  const last = h.st.log.filter((x) => x.type === 'heal').pop(), agg = L.aggregate(h.st).perChar.eris;
  ok(last.unit === 'eris' && last.tgt === 'eris' && last.src === 'staff' && agg.heals === 1 && agg.healAmount === rs.amt, '自己回復がログと集計に残る');
  h = heal(false); h.e.hp = 3;
  ok(!C.healTargets(h.st, h.e).includes(h.e), '自己回復OFF: 自分は対象外');
  ok(C.healTargets(h.st, h.l).length === 0, '杖を持たないキャラは回復対象を持たない');
}

console.log('シード再現性(CLI)');
{
  const a = sim('--n', '25', '--seed', '11', '--json'), b = sim('--n', '25', '--seed', '11', '--json'), c = sim('--n', '25', '--seed', '12', '--json');
  ok(a === b, '通し: 同じ設定・同じシードで結果が完全一致');
  ok(a !== c, '通し: シードを変えると結果が変わる');
  ok(sim('--stage', '3', '--n', '25', '--seed', '4', '--json') === sim('--stage', '3', '--n', '25', '--seed', '4', '--json'), '章別: 同じシードで完全一致');
  const j = JSON.parse(a);
  ok(j.campaign.cleared + j.campaign.failedAt.reduce((x, y) => x + y, 0) === 25 && j.stages[0].played === 25, '通し: 全試行を個別に追跡(攻略+各話での敗退=試行数)');
  ok(j.stages.every((s, i) => i === 0 || s.played === j.stages[i - 1].wins), '通し: 次の話へ進むのはその試行自身が勝った場合だけ');
}

console.log('自動シミュレーションの味方AI(AI-A / AI-B)');
{
  // AI-B の高速な移動範囲計算が core の reachable + canStop と一致すること(ZOC ON/OFF、全6章、味方・敵の両方)
  const B = require('./ai/ai_b.js')(S), T = B._test;
  let checked = 0, bad = null;
  for (const zoc of [true, false]) {
    use('ginka_base', (c) => { c.rules.fionaZoc = zoc; });
    for (let i = 0; i < S.STAGES.length && !bad; i++) {
      const st = C.createBattle(i, C.standardRoster(i), 7), rng = C.makeRng(100 + i);
      for (let k = 0; k < 12 && !bad; k++) {
        // 味方をランダムな空きマスへ動かして盤面を変える
        for (const u of C.alive(st, 'player')) { for (let tr = 0; tr < 30; tr++) { const x = Math.floor(rng() * st.w), y = Math.floor(rng() * st.h); if (C.terrain(st, x, y).cost < 99 && !C.unitAt(st, x, y)) { u.x = x; u.y = y; break; } } }
        const g = T.grid(st), occ = T.occupancy(st, g);
        for (const u of st.units.filter((v) => v.alive)) {
          const ref = [...C.reachable(st, u).values()].filter((n) => C.canStop(st, u, n.x, n.y)).map((n) => n.y * st.w + n.x).sort((a, b) => a - b);
          const got = T.stopsOf(g, occ, T.zocGrid(st, g, u.team), u).sort((a, b) => a - b);
          checked++;
          if (JSON.stringify(ref) !== JSON.stringify(got)) bad = { stage: i + 1, zoc, unit: u.uid };
        }
      }
    }
  }
  ok(!bad && checked > 1000, `AI-B の移動範囲計算が本体(reachable)と一致(${checked}通り、ZOC ON/OFF)`, bad);
  ok(T.pHit(100) === 1 && T.pHit(0) === 0 && Math.abs(T.pHit(50) - 0.5) < 1e-9 && Math.abs(T.pHit(70) - 0.82) < 1e-9, 'AI-B の命中確率は本体の判定(2つの乱数の平均)に合わせている');
  // AI-B は設定(ルール・能力値)を書き換えない
  use('ginka_base');
  const before = JSON.stringify(S.CFG), st = C.createBattle(2, C.standardRoster(2), 3);
  for (let t = 0; t < 3; t++) { B.playerTurn(st); C.startPhase(st, 'enemy'); for (const e of C.alive(st, 'enemy')) { const p = C.planEnemy(st, e); e.x = p.x; e.y = p.y; if (p.target) C.resolveCombat(st, e, p.target); } st.turn++; C.spawnReinforcements(st); C.startPhase(st, 'player'); }
  ok(JSON.stringify(S.CFG) === before, 'AI-B は戦闘中に設定を変更しない');
  const acts = st.log.filter((e) => e.type === 'action');
  ok(acts.length > 0 && acts.every((e) => ['attack', 'heal', 'potion', 'wait', 'seize'].includes(e.kind)), 'AI-B の行動はゲーム本体と同じ種類(攻撃・回復・傷薬・待機・制圧)だけ');
  // 切り替えと再現性
  const a0 = sim('--n', '15', '--seed', '5', '--json'), aA = sim('--n', '15', '--seed', '5', '--json', '--ai', 'A');
  ok(a0 === aA, '--ai を省略すると AI-A(従来の結果のまま)');
  const b1 = sim('--n', '15', '--seed', '5', '--json', '--ai', 'B'), b2 = sim('--n', '15', '--seed', '5', '--json', '--ai', 'b');
  ok(b1 === b2 && JSON.parse(b1).ai === 'B', 'AI-B: 同じ設定・同じシードで結果が完全一致');
  ok(b1 !== a0, 'AI-A と AI-B で結果が異なる(切り替えが効いている)');
  let rejected = false; try { execFileSync(process.execPath, [path.join(__dirname, 'sim.js'), '--ai', 'C', '--n', '1'], { stdio: 'pipe' }); } catch (e) { rejected = true; }
  ok(rejected, '--ai に A・B 以外を指定すると拒否');
  const j = JSON.parse(b1);
  ok(j.stages.every((s) => s.perfectWins <= s.wins && Math.abs(s.cumulativeClearRate - (s.wins / 15) * 100) < 0.01) && j.campaign.perfectClear <= j.campaign.cleared, '集計: 全員生存クリア ≤ クリア、累積突破率 = その話の勝利数 / 試行数、全章無撤退 ≤ 通し攻略');
  ok(j.stages.every((s) => Object.values(s.chars).every((c) => c.defeatRate >= 0 && c.defeatRate <= 100)), '集計: キャラ別の戦闘不能率');
}

console.log('v0.3.0: 武器の統合(話の節目の加算)・固有スキル・ローザ');
{
  const fs = require('fs'), os = require('os');
  const V5 = path.join(root, '..', '..', 'battle-pc', 'src', 'engine', 'data', 'lab', 'ginka_patch_v5_challenge.json');
  const v5 = JSON.parse(fs.readFileSync(V5, 'utf8'));
  const v6 = () => K.preset('ginka_v6');
  ok(K.validate(v6()).ok, 'ginka_v6 が検証を通る(v0.3.1 から、画面の既定は ginka_v7)');
  ok(JSON.stringify(JSON.parse(fs.readFileSync(path.join(root, 'configs', 'ginka_patch_v6.json'), 'utf8')).chars) === JSON.stringify(v6().chars), 'js/preset_v6.js は configs/ginka_patch_v6.json と同じ内容');
  ok(!!v6().chars.rosa && !v6().chars.celia && v6().chars.rosa.name === 'ローザ' && !JSON.stringify(v6()).includes('セリア'), 'ginka_v6 のキャラクターはローザ(rosa)。セリア(celia)は残っていない');
  ok(K.validate(K.preset('ginka_base')).cfg.rules.weaponMight === 'equip' && K.validate(v5).cfg.rules.weaponMight === 'equip', 'weaponMight の無い旧設定は equip(武器の威力を使う)として読む');
  ok(!K.validate((() => { const c = v6(); c.rules.weaponMight = 'none'; return c; })()).ok && !K.validate((() => { const c = v6(); c.chars.lilia.powBonus = [0, 3]; return c; })()).ok && !K.validate((() => { const c = v6(); c.enemyClasses.merc.powBonus = [0, -1]; return c; })()).ok, 'weaponMight・powBonus の不正な値は拒否');

  // 節目の加算: 話数から求め、ロスターには入れない
  K.apply(v6());
  const bonusAt = (stage, id) => unit(C.createBattle(stage, C.standardRoster(stage), 1), id).bonus;
  ok([0, 1, 2, 3, 4, 5].map((i) => bonusAt(i, 'lilia')).join() === '0,0,3,3,7,7' && [1, 2, 4].map((i) => bonusAt(i, 'eris')).join() === '0,5,10', '味方の加算は第3話・第5話から(リリア 0/3/7、エリス 0/5/10)');
  ok(bonusAt(1, 'merc') === 0 && bonusAt(2, 'merc') === 3 && bonusAt(5, 'merc') === 3 && bonusAt(5, 'helga') === 0, '敵の兵種の加算は第3話から +3。ボスには加算が無い(能力値に含めてある)');
  {
    const roster = C.standardRoster(2), before = JSON.stringify(roster);
    const st = C.createBattle(2, roster, 1); C.syncRoster(st, roster);
    const st2 = C.createBattle(2, roster, 1); C.syncRoster(st2, roster); // やり直し・再プレイ
    const li = unit(st2, 'lilia'), e = unit(st2, 'soldier');
    ok(JSON.stringify(roster) === before && li.pow === roster.find((r) => r.id === 'lilia').pow && li.bonus === 3, '加算はロスター(保存する能力値)に入らない。戦闘を作り直しても二重に足されない');
    ok(C.atkBase(li) === li.pow + 3 && C.forecast(st2, li, e, e.x - 1, e.y).a.dmg === Math.max(0, li.pow + 3 - e.def - C.terrain(st2, e.x, e.y).def), 'ダメージは「攻撃力 + 節目の加算 − 守備」。武器の威力は使わない');
    const er = unit(st2, 'eris'); ok(C.healAmount(er) === er.pow + 10 + 5, '回復量は「攻撃力 + 10 + 節目の加算」');
    K.apply((() => { const c = v6(); c.rules.autoWeapon = false; return c; })());
    ok(unit(C.createBattle(4, C.standardRoster(4), 1), 'lilia').bonus === 0, 'autoWeapon が OFF なら、型も加算も1段階目のまま');
    K.apply(v6());
  }

  // 固有スキル
  {
    const st = C.createBattle(4, C.standardRoster(4), 1), mi = unit(st, 'mina'), ro = unit(st, 'rosa'), e = unit(st, 'soldier'), ar = unit(st, 'archer');
    const base = (a, d) => Math.max(0, Math.min(100, a.weapon.crit + Math.floor(a.skl / 2) - Math.floor(d.skl / 2)));
    const act = C.forecast(st, mi, ar, ar.x - 2, ar.y), cnt = C.forecast(st, ar, mi, mi.x - 2, mi.y);
    ok(act.a.crit === Math.min(100, base(mi, ar) + 15) && cnt.d && cnt.d.crit === base(mi, ar), 'ミーナ「狙撃」: 自分から攻撃した時だけ必殺 +15(反撃には付かない)');
    ok(S.CHARS.mina.skillDesc === '自分から攻撃した時、必殺+15' && S.CHARS.rosa.skillDesc === '敵から攻撃された時、敵の命中−15', '固有スキルの説明文');
    const hitOn = (cfg) => { K.apply(cfg); const s = C.createBattle(4, C.standardRoster(4), 1), r = unit(s, 'rosa'), x = unit(s, 'soldier'); return [C.forecast(s, x, r, r.x - 1, r.y).a.hit, C.forecast(s, r, x, x.x - 1, x.y).d.hit]; };
    const withSkill = hitOn(v6()), without = hitOn((() => { const c = v6(); delete c.chars.rosa.passive; return c; })());
    ok(without[0] > 15 && withSkill[0] === without[0] - 15 && withSkill[1] === without[1] - 15, 'ローザ「見切り」: 敵の命中が 15 下がる(敵から攻撃された時も、敵の反撃の時も)', [withSkill, without]);
    const liHit = (cfg) => { K.apply(cfg); const s = C.createBattle(4, C.standardRoster(4), 1), l = unit(s, 'lilia'), x = unit(s, 'soldier'); return C.forecast(s, x, l, l.x - 1, l.y).a.hit; };
    ok(liHit(v6()) === liHit((() => { const c = v6(); delete c.chars.rosa.passive; return c; })()), 'ローザのスキルは、ほかの味方への命中には影響しない');
    K.apply(v6()); void e; void ro;
  }

  // 節目の加算は、武器の威力(v5-B)と同じ結果になる: 固有スキルだけ v5-B に戻した v6 と、v5-B を、同じシードで通しで比べる
  {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-v030-'));
    const eq = v6(); eq.chars.mina.passive = v5.chars.mina.passive; eq.chars.rosa.passive = v5.chars.celia.passive;
    fs.writeFileSync(path.join(tmp, 'eq.json'), JSON.stringify(eq));
    const back = (s) => s.replace(/rosa/g, 'celia').replace(/ローザ/g, 'セリア');
    for (const ai of ['A', 'B']) {
      sim('--config', path.join(tmp, 'eq.json'), '--ai', ai, '--n', '12', '--seed', '5', '--out', path.join(tmp, 'eq' + ai));
      sim('--config', V5, '--ai', ai, '--n', '12', '--seed', '5', '--out', path.join(tmp, 'v5' + ai));
      const rd = (d, f) => fs.readFileSync(path.join(tmp, d + ai, f), 'utf8');
      ok(rd('eq', 'trials.csv') === rd('v5', 'trials.csv') && back(rd('eq', 'chars.csv')) === rd('v5', 'chars.csv'), 'AI-' + ai + ': 節目の加算(名前はローザ)と v5-B(武器の威力、名前はセリア)で、通しの結果が1試行ずつ同じ');
    }
    sim('--preset', 'ginka_v6', '--ai', 'B', '--n', '12', '--seed', '5', '--out', path.join(tmp, 'v6B'));
    ok(fs.readFileSync(path.join(tmp, 'v6B', 'trials.csv'), 'utf8') !== fs.readFileSync(path.join(tmp, 'v5B', 'trials.csv'), 'utf8'), '固有スキルを変えた ginka_v6 は、v5-B と結果が変わる(スキルが効いている)');
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  K.apply(K.preset('ginka_base'));
}

console.log('v0.3.1: レベル別の能力値(levelStats)・ginka_v7');
{
  const fs = require('fs');
  const v6 = () => K.preset('ginka_v6'), v7 = () => K.preset('ginka_v7');
  const v6file = JSON.parse(fs.readFileSync(path.join(root, 'configs', 'ginka_patch_v6.json'), 'utf8'));
  const v7file = JSON.parse(fs.readFileSync(path.join(root, 'configs', 'ginka_patch_v7.json'), 'utf8'));
  ok(K.validate(v7()).ok, 'ginka_v7 が検証を通る(v0.4.0 から、画面の既定は全15話の ginka_v8)');
  ok(JSON.stringify(v7file.chars) === JSON.stringify(v7().chars), 'js/preset_v7.js は configs/ginka_patch_v7.json と同じ内容');
  {
    const strip = (c) => { const o = JSON.parse(JSON.stringify(c)); for (const k of ['label', 'basedOn', 'derivedFrom', 'preset']) delete o[k]; delete o.chars.lilia.levelStats; delete o.chars.mina.levelStats; const f = o.chars.fiona; f.base[5] = f.grow[5] = 0; f.passive = { id: f.passive.id }; return JSON.stringify(o); };
    ok(strip(v7file) === strip(v6file), 'ginka_v7 と ginka_v6 の違いは、リリア・ミーナの levelStats と、フィオナの魔防・大盾(2026-12-16)だけ');
  }
  const N = S.STAT_KEYS;
  const table = { lilia: [[24, 11, 7, 8, 8, 3], [25, 11, 8, 8, 8, 3], [25, 12, 8, 9, 8, 3], [26, 12, 8, 9, 9, 3], [27, 13, 9, 10, 9, 4]],
                  mina: [[19, 11, 8, 7, 4, 2], [20, 11, 8, 8, 4, 2], [20, 12, 9, 8, 4, 2], [21, 12, 9, 9, 4, 2], [21, 13, 10, 9, 5, 3]] };
  K.apply(v7());
  for (const id of ['lilia', 'mina']) ok([1, 2, 3, 4, 5].every((L) => JSON.stringify(C.statsAt(id, L)) === JSON.stringify(table[id][L - 1])), id + ' の Lv1〜5 の能力値が、採用した表どおり', [1, 2, 3, 4, 5].map((L) => C.statsAt(id, L)));
  {
    // 戦闘中のレベルアップ: 上昇量が表の差になり、Lv5 で表の値(= v6 と同じ値)に着く
    const st = C.createBattle(0, C.standardRoster(0), 1), u = unit(st, 'mina');
    const gains = [];
    for (let i = 0; i < 4; i++) { const before = N.map((k) => u[k]); C.addExp(u, 100, st.rng, st); gains.push(N.map((k, j) => u[k] - before[j]).join('')); }
    ok(u.lv === 5 && gains.join(' ') === '100100 011000 100100 011011' && N.every((k, i) => u[k] === table.mina[4][i]), 'ミーナ: Lv2〜5 のレベルアップで毎回何かが上がり、Lv5 で表の値になる', gains);
  }
  {
    const empty = [];
    for (const id of S.CHAR_ORDER) { const c = S.CHARS[id]; for (let L = c.joinLv + 1; L <= 20; L++) { const g = c.grow.map((_, i) => C.fixedBonus(c, i, L) - C.fixedBonus(c, i, L - 1)); if (!g.some(Boolean)) empty.push(id + ' Lv' + L); } }
    ok(empty.length === 0, 'ginka_v7: 加入した後のレベルアップ(Lv20 まで)で、何も上がらないものが無い', empty);
  }
  {
    // フィオナは魔防だけが v6 と違う(2026-12-16)ので、魔防を除いて比べる
    const at = (id, L) => C.statsAt(id, L).slice(0, id === 'fiona' ? 5 : 6).join();
    const s6 = (() => { K.apply(v6()); return S.CHAR_ORDER.map((id) => [5, 8, 12, 20].map((L) => at(id, L)).join('/')).join(' '); })();
    const s7 = (() => { K.apply(v7()); return S.CHAR_ORDER.map((id) => [5, 8, 12, 20].map((L) => at(id, L)).join('/')).join(' '); })();
    ok(s6 === s7, 'Lv5 から先の能力値は、全員 v6 と同じ(フィオナの魔防を除く)');
    K.apply(v6());
    ok([2, 4].map((L) => C.statsAt('mina', L).join()).join(' ') === '19,11,8,7,4,2 20,12,9,8,4,2', 'levelStats の無い ginka_v6 は、これまでどおり式で求める');
  }
  const bad = (edit) => !K.validate((() => { const c = v7(); edit(c); return c; })()).ok;
  ok(bad((c) => { c.chars.mina.levelStats = { 1: [19, 11, 8, 7, 4, 2] }; }) && bad((c) => { c.chars.mina.levelStats = { 2: [20, 11, 8] }; }) && bad((c) => { c.chars.mina.levelStats = { 2: [0, 11, 8, 8, 4, 2] }; }) && bad((c) => { c.chars.mina.levelStats = { x: [20, 11, 8, 8, 4, 2] }; }) && bad((c) => { c.chars.mina.levelStats = [1]; }), 'levelStats の誤り(基準レベル以下・6個でない・HP 0・レベルが数でない・配列)を検証で止める');
  K.apply(K.preset('ginka_base'));
}

console.log('v0.4.0: 全15話(追加の話・敵兵種・ボス)・ginka_v8');
{
  const fs = require('fs');
  const v7 = () => K.preset('ginka_v7'), v8 = () => K.preset('ginka_v8');
  const v7file = JSON.parse(fs.readFileSync(path.join(root, 'configs', 'ginka_patch_v7.json'), 'utf8'));
  const v8file = JSON.parse(fs.readFileSync(path.join(root, 'configs', 'ginka_patch_v8.json'), 'utf8'));
  const v8v = K.validate(v8());
  ok(v8v.ok && K.DEFAULT_PRESET === 'ginka_v8', 'ginka_v8 が検証を通り、画面の既定のプリセットになっている', v8v.errors);
  ok(JSON.stringify(v8file.stages) === JSON.stringify(v8().stages) && JSON.stringify(v8file.chars) === JSON.stringify(v8().chars), 'js/preset_v8.js は configs/ginka_patch_v8.json と同じ内容');
  {
    // 第1話〜第6話の配置・味方は v7 のまま。第4・6話は敵将撃破に変更。
    const strip = (c) => { const o = JSON.parse(JSON.stringify(c)); for (const k of ['label', 'title', 'basedOn', 'derivedFrom', 'preset']) delete o[k]; o.stages = o.stages.slice(0, 6); o.rules.potionCount = o.rules.potionCount.slice(0, 6); delete o.exp.maxLv; for (const k of Object.keys(S.EXT.ENEMY_CLASSES)) delete o.enemyClasses[k]; for (const k of Object.keys(S.EXT.BOSSES)) delete o.bosses[k]; return JSON.stringify(o); };
    const expected = JSON.parse(JSON.stringify(v7file));
    for (const i of [3, 5]) expected.stages[i].objective = 'boss';
    ok(strip(v8file) === strip(expected), 'ginka_v8 の第1話〜第6話は第4・6話の勝利条件以外 ginka_v7 と同じ');
    ok(v8file.stages.length === 15 && v8file.rules.potionCount.length === 15 && v8file.exp.maxLv === 30, 'ginka_v8 は全15話・傷薬15話ぶん・最大Lv30');
  }
  K.apply(v8());
  ok(S.STAGES.length === 15 && S.STAGES.slice(6).every((s, i) => s.title === S.EXT.STAGES[i].title && s.paint === false && s.map.length === S.MAP_H && s.map.every((r) => r.length === S.MAP_W)), '追加の9話が 16×11 の地形で読み込まれ、一枚絵を敷かない');
  ok(['cavalry', 'sniper', 'berserker', 'sorcerer', 'knight', 'wolf'].every((k) => S.ENEMY_CLASSES[k]) && ['greta', 'odile', 'margit', 'sieglinde', 'elvira'].every((k) => S.BOSSES[k]) && S.WEAPONS.fang, '追加の敵兵種・ボス・武器が使える');
  {
    const levels = S.STAGES.map((s) => { const lv = s.enemies.concat(...s.reinforce.map((r) => r.units)).filter((e) => !S.BOSSES[e[0]]).map((e) => e[1]); return lv.reduce((a, b) => a + b, 0) / lv.length; });
    ok(levels.slice(5).every((v, i, a) => i === 0 || v >= a[i - 1]), '第6話から先、雑兵(増援を含む)の平均レベルは話ごとに下がらない', levels.map((v) => v.toFixed(1)));
    ok(S.STAGES.slice(6).every((s, i, a) => i === 0 || s.stdLv > a[i - 1].stdLv) && S.STAGES[6].stdLv > S.STAGES[5].stdLv, '標準レベル(章別テスト)は第7話から1話ごとに上がる', S.STAGES.map((s) => s.stdLv));
    const objectives = S.STAGES.slice(6).map((s) => s.objective);
    ok([...new Set(objectives)].sort().join(',') === 'boss,rout,survive', '追加の話は敵将撃破・全滅・防衛の3種類', objectives);
    ok([3, 5, 10, 14].every((i) => S.STAGES[i].objective === 'boss'), '旧制圧マップは敵将撃破で勝利');
  }
  for (let i = 6; i < 15; i++) {
    const r = C.standardRoster(i), st = C.createBattle(i, r, 1), ps = st.units.filter((u) => u.team === 'player'), es = st.units.filter((u) => u.team === 'enemy');
    ok(ps.length === 6 && es.length === S.STAGES[i].enemies.length && es.every((u) => C.terrain(st, u.x, u.y).cost < 99), `第${i + 1}話: 6人が出撃し、敵 ${es.length} 体が配置される`);
  }
  {
    const st = C.createBattle(7, C.standardRoster(7), 1), g = st.units.find((u) => u.id === 'greta'), sn = st.units.find((u) => u.id === 'sniper');
    ok(g && g.name === 'グレタ' && g.sprite === 'ceres' && g.boss && g.weapon.rmax === 3, '追加のボスは名前と既存の絵(sprite)と武器を持つ', g && [g.name, g.sprite, g.weapon.name]);
    ok(sn && sn.weapon.name === '氷雨の長弓' && sn.weapon.rmin === 2 && sn.weapon.rmax === 3 && sn.pow === Math.round(12 + 0.45 * 11), '狙撃兵は第3話以降、射程2〜3の長弓を使う', sn && [sn.weapon.name, sn.pow]);
    const w = C.createBattle(9, C.standardRoster(9), 1).units.find((u) => u.id === 'wolf');
    ok(w && w.weapon.name === '牙' && w.mov === 6 && w.sprite === 'wolf', '魔狼は牙で戦い、移動6');
  }
  ok(K.apply(v8()).exp.maxLv === 30 && C.statsAt('lilia', 30).every((v, i) => v > C.statsAt('lilia', 20)[i] || S.CHARS.lilia.grow[i] < 10), 'Lv20 から先も固定成長で能力値が伸びる', [C.statsAt('lilia', 20), C.statsAt('lilia', 30)]);
  {
    // 6話の設定は、追加データがあっても従来どおり(追加の兵種・武器は使えない)
    K.apply(v7());
    ok(S.STAGES.length === 6 && !S.ENEMY_CLASSES.wolf && !S.BOSSES.greta && !S.WEAPONS.fang, '6話の設定では、追加の話・敵・武器は出てこない');
    const bad = (cfg) => !K.validate(cfg).ok;
    ok(bad((() => { const c = v7(); c.stages[1].enemies.push(['wolf', 3, 5, 5, 'c']); return c; })()), '6話の設定で追加の兵種を使うと拒否');
    ok(bad((() => { const c = v8(); c.stages.push(JSON.parse(JSON.stringify(c.stages[14]))); c.rules.potionCount.push(0); return c; })()), '16話以上は拒否');
    ok(bad((() => { const c = v8(); c.rules.potionCount.pop(); return c; })()), '傷薬の数が話数と合わないと拒否');
    const short = K.validate((() => { const c = v8(); c.stages = c.stages.slice(0, 9); c.rules.potionCount = c.rules.potionCount.slice(0, 9); return c; })());
    ok(short.ok, '途中の話まで(第9話まで)の設定も使える', short.errors);
  }
  {
    // 通し: 15話ぶんのシードで同じ結果になる(再現性)
    const run = () => { K.apply(v8()); const roster = []; C.joinRoster(roster, 0); const st = C.createBattle(12, C.standardRoster(12), 99); return JSON.stringify(st.units.map((u) => [u.uid, u.hp, u.pow, u.x, u.y])); };
    ok(run() === run(), '追加の話もシードで再現できる');
  }
  {
    const out = sim('--config', path.join(root, 'configs', 'ginka_patch_v8.json'), '--stage', '15', '--n', '2', '--seed', '5', '--ai', 'B', '--json');
    const j = JSON.parse(out.slice(out.indexOf('{')));
    ok(j.stages && j.stages[0] && j.stages[0].stage === 15 && j.stages[0].played === 2, 'シミュレーションで第15話を動かせる');
  }
  K.apply(K.preset('ginka_base'));
}

if (process.argv[2]) {
  console.log('原版との一致(orig_fable)');
  let out = ''; try { out = execFileSync(process.execPath, [path.join(__dirname, 'check_orig_parity.js'), process.argv[2]]).toString().trim(); } catch (e) { out = String(e.stdout || e.message).trim(); }
  ok(out.startsWith('一致'), out.split('\n').pop());
}
console.log(`\n${pass} 件成功 / ${fail} 件失敗`);
process.exit(fail ? 1 : 0);
