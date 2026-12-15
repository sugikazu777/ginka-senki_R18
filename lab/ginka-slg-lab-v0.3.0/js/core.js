// 戦闘ロジック(描画に依存しない純粋な処理)
// 戦闘ルールと経験値設定は常に S.CFG(config.js)を参照する。ブラウザ・敵AI・戦闘予測・CLI で共通。
(function (G) {
  const S = G.SRPG;
  const C = (S.core = {});
  const key = (x, y) => x + ',' + y;
  const dist = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  C.key = key; C.dist = dist;
  const R = () => S.CFG.rules, X = () => S.CFG.exp;

  // シード付き乱数(mulberry32)。同じシードなら同じ列を返す
  C.makeRng = function (seed) {
    let a = (seed >>> 0) || 1;
    return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };

  C.tierFor = (stageIdx) => (R().autoWeapon ? Math.min(2, Math.floor(stageIdx / 2)) : 0);

  // v0.3.0 武器威力の扱い(rules.weaponMight)
  //   equip     … 武器の威力を攻撃に足す(v0.2.0 までと同じ)
  //   milestone … 武器の威力は使わない。代わりに、話の節目で攻撃力に加算する(powBonus)。
  //               加算は戦闘開始時に話数から求めて u.bonus に持つ。ロスター(保存する能力値)には入れないので、
  //               章の再開・やり直し・再プレイで二重に足されることはない。
  C.milestone = () => R().weaponMight === 'milestone';
  const bonusAt = (c, i) => (C.milestone() && Array.isArray(c.powBonus) ? c.powBonus[i] || 0 : 0);
  // 攻撃・回復の計算に使う攻撃力(武器の威力、または節目の加算を含む)
  C.atkBase = (u) => (C.milestone() ? u.pow + (u.bonus || 0) : u.pow + u.weapon.mt);

  // 固定成長: base は baseLv 時点の値。Lv L での累積上昇量 = floor(成長率% × (L − baseLv) / 100)
  // v0.3.1: levelStats に Lv L の能力値があれば、式の代わりにその値を使う(レベルアップの上昇量も、この値との差になる)
  C.fixedBonus = (c, i, lv) => { const t = c.levelStats && c.levelStats[lv]; return t ? t[i] - c.base[i] : Math.floor((c.grow[i] * Math.max(0, lv - c.baseLv)) / 100); };
  C.statsAt = (id, lv) => { const c = S.CHARS[id]; return c.base.map((b, i) => b + C.fixedBonus(c, i, lv)); };
  // 加入時(または任意レベル)のロスター項目。加入時レベルが基準レベルより高い分は固定成長式で一度だけ加算する
  C.newRosterEntry = function (id, lv, exp) {
    const c = S.CHARS[id];
    if (lv === undefined) { lv = c.joinLv; exp = c.joinExp; }
    const s = C.statsAt(id, lv);
    return { id, lv, exp: exp || 0, maxhp: s[0], pow: s[1], skl: s[2], spd: s[3], def: s[4], res: s[5] };
  };
  // その章までに加入しているはずのキャラをロスターへ追加する(通しプレイ用)。追加したIDを返す
  C.joinRoster = function (roster, stageIdx) {
    const added = [];
    for (const id of S.CHAR_ORDER) if (S.CHARS[id].joinStage <= stageIdx + 1 && !roster.find((r) => r.id === id)) { roster.push(C.newRosterEntry(id)); added.push(id); }
    return added;
  };
  // 章別テスト用の標準ロスター。既存メンバーは stages[i].stdLv、その章の加入者は加入時レベル。stages[i].testRoster で上書き可
  C.standardRoster = function (stageIdx) {
    const stage = S.STAGES[stageIdx], n = stageIdx + 1, out = [];
    for (const id of S.CHAR_ORDER) {
      const c = S.CHARS[id]; if (c.joinStage > n) continue;
      const o = (stage.testRoster || []).find((t) => t.id === id) || {};
      const lv = o.lv !== undefined ? o.lv : c.joinStage === n ? c.joinLv : Math.max(c.joinLv, stage.stdLv);
      const r = C.newRosterEntry(id, lv, o.exp !== undefined ? o.exp : c.joinStage === n ? c.joinExp : 0);
      S.STAT_KEYS.forEach((k) => { if (o[k] !== undefined) r[k] = o[k]; });
      out.push(r);
    }
    return out;
  };

  function playerUnit(r, tier, pos, stageIdx) {
    const c = S.CHARS[r.id];
    return {
      uid: r.id, id: r.id, team: 'player', name: c.name, cls: c.cls, sprite: c.asset, portrait: c.asset,
      lv: r.lv, exp: r.exp, maxhp: r.maxhp, hp: r.maxhp, pow: r.pow, skl: r.skl, spd: r.spd, def: r.def, res: r.res,
      mov: c.mov, weapon: c.weapons[tier], bonus: bonusAt(c, tier), skill: c.skill, passive: c.passive || null, armor: !!c.armor, lord: !!c.lord, zoc: !!c.zoc,
      potions: R().potionCount[stageIdx], x: pos[0], y: pos[1], acted: false, alive: true,
    };
  }

  // 敵の武器は S.WEAPONS をそのまま使う(味方の武器設定とは独立)。反撃射程=攻撃射程
  const enemyWeapon = (k) => { const w = S.WEAPONS[k]; return Object.assign({}, w, { crmin: w.rmin, crmax: w.rmax }); };
  function enemyUnit(st, e, stageIdx) {
    const [cid, lv, x, y, ai] = e;
    const aiName = { c: 'charge', g: 'guard', b: 'boss' }[ai];
    const b = S.BOSSES[cid];
    const uid = cid + '#' + ++st.eseq;
    if (b) {
      const s = b.stats;
      return {
        uid, id: cid, team: 'enemy', name: b.name, cls: b.cls, sprite: b.sprite || cid, portrait: b.sprite || cid, boss: true, // v0.4.0: 追加のボスは既存の絵(b.sprite)を使う
        lv: b.lv, exp: 0, maxhp: s[0], hp: s[0], pow: s[1], skl: s[2], spd: s[3], def: s[4], res: s[5],
        mov: b.mov, weapon: enemyWeapon(b.weapon), bonus: 0, armor: !!b.armor, ai: aiName, x, y, acted: false, alive: true,
      };
    }
    const c = S.ENEMY_CLASSES[cid];
    const st6 = c.base.map((v, i) => Math.round(v + c.grow[i] * (lv - 1)));
    return {
      uid, id: cid, team: 'enemy', name: c.name, cls: c.name, sprite: c.sprite, portrait: null,
      lv, exp: 0, maxhp: st6[0], hp: st6[0], pow: st6[1], skl: st6[2], spd: st6[3], def: st6[4], res: st6[5],
      mov: c.mov, weapon: enemyWeapon(c.weapons[stageIdx >= 2 ? 1 : 0]), bonus: bonusAt(c, stageIdx >= 2 ? 1 : 0), armor: !!c.armor, ai: aiName, x, y, acted: false, alive: true,
    };
  }

  C.terrain = (st, x, y) => (x < 0 || y < 0 || x >= st.w || y >= st.h ? S.TERRAIN['#'] : S.TERRAIN[st.stage.map[y][x]]);
  C.unitAt = (st, x, y) => st.units.find((u) => u.alive && u.x === x && u.y === y) || null;
  C.alive = (st, team) => st.units.filter((u) => u.alive && u.team === team);
  C.lord = (st) => st.units.find((u) => u.lord);

  function freeTileNear(st, x, y) {
    for (let r = 0; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.abs(dx) + Math.abs(dy) !== r) continue;
      const tx = x + dx, ty = y + dy;
      if (C.terrain(st, tx, ty).cost < 99 && !C.unitAt(st, tx, ty)) return [tx, ty];
    }
    return null;
  }

  // seed を指定すると戦闘中の乱数(命中・必殺・成長・盾)がすべて再現可能になる
  C.createBattle = function (stageIdx, roster, seed) {
    const stage = S.STAGES[stageIdx];
    const tier = C.tierFor(stageIdx);
    if (seed === undefined) seed = Math.floor(Math.random() * 2147483647);
    const st = { stageIdx, stage, turn: 1, phase: 'player', units: [], bossDefeated: false, w: S.MAP_W, h: S.MAP_H, seed, rng: C.makeRng(seed), log: [], eseq: 0 };
    const lordId = S.CHAR_ORDER.find((id) => S.CHARS[id].lord);
    // 未加入キャラは出撃させない。並びは設定の order に揃える
    const deploy = roster.filter((r) => S.CHARS[r.id] && S.CHARS[r.id].joinStage <= stageIdx + 1).sort((a, b) => S.CHAR_ORDER.indexOf(a.id) - S.CHAR_ORDER.indexOf(b.id));
    for (const r of deploy) {
      let pos = stage.players[r.id];
      if (!pos || C.unitAt(st, pos[0], pos[1])) { const base = stage.players[lordId] || [0, 0]; pos = freeTileNear(st, base[0], base[1]); }
      if (pos) st.units.push(playerUnit(r, tier, pos, stageIdx));
    }
    stage.enemies.forEach((e) => st.units.push(enemyUnit(st, e, stageIdx)));
    if (stageIdx > 0 && tier !== C.tierFor(stageIdx - 1)) {
      // 節目の話: equip は武器の更新、milestone は攻撃力の加算を記録する
      if (C.milestone()) { for (const u of C.alive(st, 'player')) if (u.bonus !== bonusAt(S.CHARS[u.id], C.tierFor(stageIdx - 1))) st.log.push({ type: 'milestone', t: 1, unit: u.uid, bonus: u.bonus }); }
      else for (const u of C.alive(st, 'player')) st.log.push({ type: 'weapon', t: 1, unit: u.uid, weapon: u.weapon.name });
    }
    st.log.push({ type: 'turn', t: 1, alive: C.alive(st, 'player').map((u) => u.uid) });
    return st;
  };

  function moveCost(st, u, x, y) {
    const t = C.terrain(st, x, y);
    if (t.cost >= 99 || (t.noArmor && u.armor)) return Infinity;
    return t.cost;
  }

  // ZOC(rules.fionaZoc): zoc 持ちユニットの上下左右4マス。team(移動する側)から見た相手のZOCマスを返す。
  // 戦闘不能になった持ち主のZOCは含まれない
  C.zocTiles = function (st, team) {
    const set = new Set();
    if (!R().fionaZoc) return set;
    for (const h of st.units) {
      if (!h.alive || !h.zoc || h.team === team) continue;
      for (const [dx, dy] of DIRS) { const x = h.x + dx, y = h.y + dy; if (C.terrain(st, x, y).cost < 99) set.add(key(x, y)); }
    }
    return set;
  };

  // 移動可能範囲: Map(key -> {x,y,cost,prev}) ※味方はすり抜け可・停止不可
  // 相手のZOCマスには進入できるが、そこで移動終了(その先へは進めない)。ZOC内から移動を始める場合は離脱できる。
  // 手動操作・危険範囲・敵AI・自動シミュレーションはすべてこの関数を通る
  C.reachable = function (st, u, opts) {
    opts = opts || {};
    const maxMove = opts.unlimited ? 999 : u.mov;
    const zoc = opts.ignoreUnits ? null : C.zocTiles(st, u.team);
    const res = new Map();
    res.set(key(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: null });
    const open = [{ x: u.x, y: u.y, cost: 0 }];
    while (open.length) {
      open.sort((a, b) => a.cost - b.cost);
      const cur = open.shift();
      if (cur.cost > res.get(key(cur.x, cur.y)).cost) continue;
      if (zoc && zoc.size && (cur.x !== u.x || cur.y !== u.y) && zoc.has(key(cur.x, cur.y))) continue;
      for (const [dx, dy] of DIRS) {
        const nx = cur.x + dx, ny = cur.y + dy;
        const c = moveCost(st, u, nx, ny);
        if (c === Infinity) continue;
        if (!opts.ignoreUnits) { const o = C.unitAt(st, nx, ny); if (o && o.team !== u.team) continue; }
        const nc = cur.cost + c;
        if (nc > maxMove) continue;
        const k = key(nx, ny);
        if (!res.has(k) || res.get(k).cost > nc) { res.set(k, { x: nx, y: ny, cost: nc, prev: key(cur.x, cur.y) }); open.push({ x: nx, y: ny, cost: nc }); }
      }
    }
    return res;
  };
  C.canStop = (st, u, x, y) => { const o = C.unitAt(st, x, y); return !o || o === u; };
  C.pathTo = function (reach, x, y) {
    const path = []; let k = key(x, y);
    while (k) { const n = reach.get(k); if (!n) break; path.unshift({ x: n.x, y: n.y }); k = n.prev; }
    return path;
  };

  // 能動攻撃(と杖)の射程。反撃は weapon.crmin〜crmax で別に判定する
  C.inRange = (w, d) => d >= w.rmin && d <= w.rmax;
  // (x,y)から武器が届くマス一覧
  C.rangeTiles = function (st, x, y, w) {
    const out = [];
    for (let dy = -w.rmax; dy <= w.rmax; dy++) for (let dx = -w.rmax; dx <= w.rmax; dx++) {
      const d = Math.abs(dx) + Math.abs(dy), tx = x + dx, ty = y + dy;
      if (d >= w.rmin && d <= w.rmax && tx >= 0 && ty >= 0 && tx < st.w && ty < st.h) out.push({ x: tx, y: ty });
    }
    return out;
  };

  const TRI = { sword: 'axe', axe: 'lance', lance: 'sword' };
  function triangle(a, b) { if (TRI[a] === b) return 1; if (TRI[b] === a) return -1; return 0; }
  C.triangle = triangle;

  const passive = (u, id) => (u.passive && u.passive.id === id ? u.passive : null);
  function aura(st, u, x, y) {
    if (u.team !== 'player' || u.lord) return 0;
    const l = C.lord(st), p = l && passive(l, 'banner');
    return p && l.alive && dist(x, y, l.x, l.y) <= p.range ? p.value : 0;
  }

  // 片側の攻撃性能。initiating=自分から仕掛けた側か
  function strike(st, a, d, ax, ay, initiating) {
    const r = R(), w = a.weapon, aP = a.team === 'player';
    const tri = r.triangle ? triangle(w.type, d.weapon.type) : 0;
    const tt = C.terrain(st, d.x, d.y);
    const focus = passive(a, 'focus'), snipe = passive(a, 'snipe'), keen = passive(a, 'crit');
    const snipeCrit = passive(a, 'snipeCrit'), evade = passive(d, 'evade'); // v0.3.0
    const atk = C.atkBase(a) + tri + (focus && initiating ? focus.value : 0);
    const mit = (w.magic ? d.res : d.def) + tt.def;
    const dmg = Math.max(0, atk - mit);
    let hit = w.hit + a.skl * 2 + tri * 15 + aura(st, a, ax, ay) + (snipe && initiating ? snipe.value : 0);
    hit -= d.spd * 2 + tt.avo + aura(st, d, d.x, d.y) + (evade ? evade.value : 0);
    hit = clamp(Math.round(hit), 0, 100);
    if (aP && r.playerSureHit) hit = 100;                        // 味方必中
    if (!aP && d.team === 'player' && !r.playerEvade) hit = 100; // 味方回避なし
    // 必殺ダメージ: after=(攻撃−防御)×倍率 / before=攻撃×倍率−防御
    const critDmg = r.critOrder === 'before' ? Math.max(0, Math.round(atk * r.critMult) - mit) : Math.round(dmg * r.critMult);
    let crit = w.crit + Math.floor(a.skl / 2) + (keen ? keen.value : 0) - Math.floor(d.skl / 2) + (snipeCrit && initiating ? snipeCrit.value : 0);
    crit = critDmg > 0 && (aP ? r.playerCrit : r.enemyCrit) ? clamp(crit, 0, 100) : 0;
    const mayDouble = r.doubleMode !== 'none' && (r.doubleMode === 'both' || initiating) && (aP ? r.playerDouble : r.enemyDouble);
    return { dmg, critDmg, hit, crit, double: mayDouble && a.spd - d.spd >= r.doubleSpd, tri };
  }

  // 戦闘予測。aが(ax,ay)からdを攻撃する
  C.forecast = function (st, a, d, ax, ay) {
    if (ax === undefined) { ax = a.x; ay = a.y; }
    const ox = a.x, oy = a.y; a.x = ax; a.y = ay; // 地形補正を攻撃位置で計算するため一時移動
    const dd = dist(ax, ay, d.x, d.y);
    const A = strike(st, a, d, ax, ay, true);
    const canCounter = d.weapon.type !== 'staff' && dd >= d.weapon.crmin && dd <= d.weapon.crmax; // 反撃は反撃射程で判定
    const D = canCounter ? strike(st, d, a, d.x, d.y, false) : null;
    a.x = ox; a.y = oy;
    return { a: A, d: D };
  };

  // 経験値。active=味方が自分から攻撃した戦闘か(false なら反撃での獲得)
  C.expFor = function (p, e, dealt, killed, active) {
    const x = X(); let v;
    if (killed) v = clamp(x.killBase + (e.lv - p.lv) * x.killLvCoef, x.killMin, x.killMax) + (e.boss ? x.bossBonus : 0);
    else if (dealt) v = clamp(x.hitBase + (e.lv - p.lv) * x.hitLvCoef, x.hitMin, x.hitMax);
    else v = x.miss;
    return Math.max(0, Math.round((v * (active === false ? x.counterRate : x.activeRate)) / 100));
  };

  // st を渡すとログに記録する。src は 'combat' | 'heal'
  C.addExp = function (u, amt, rng, st, src) {
    const ups = [], maxLv = X().maxLv, c = S.CHARS[u.id];
    if (u.lv >= maxLv) return ups;
    u.exp += amt;
    while (u.exp >= 100 && u.lv < maxLv) {
      u.exp -= 100; u.lv++;
      const gains = [0, 0, 0, 0, 0, 0];
      if (R().growth === 'fixed') c.grow.forEach((p, i) => { gains[i] = C.fixedBonus(c, i, u.lv) - C.fixedBonus(c, i, u.lv - 1); });
      else {
        c.grow.forEach((p, i) => { if (rng() * 100 < p) gains[i] = 1; });
        if (!gains.some(Boolean)) gains[0] = 1;
      }
      S.STAT_KEYS.forEach((k, i) => { u[k] += gains[i]; });
      u.hp += gains[0];
      ups.push({ lv: u.lv, gains });
    }
    if (u.lv >= maxLv) u.exp = 0;
    if (st) {
      st.log.push({ type: 'exp', t: st.turn, unit: u.uid, amt, src: src || 'combat', lv: u.lv, exp: u.exp });
      for (const up of ups) st.log.push({ type: 'levelup', t: st.turn, unit: u.uid, lv: up.lv, gains: up.gains });
    }
    return ups;
  };

  // 戦闘を解決。eventsに各攻撃の結果、expに味方の経験値情報
  C.resolveCombat = function (st, a, d, rng) {
    rng = rng || st.rng;
    const f = C.forecast(st, a, d);
    const events = [];
    const dealt = new Map([[a, false], [d, false]]);
    // role: active=能動攻撃 / counter=反撃 / follow=能動側の追撃 / counterFollow=反撃側の追撃
    const doStrike = (att, tgt, s, role) => {
      if (!att.alive || !tgt.alive) return;
      const roll = ((rng() + rng()) / 2) * 100;
      const ev = { att, tgt, role, hit: roll < s.hit, crit: false, dmg: 0, shield: false };
      if (ev.hit) {
        ev.crit = rng() * 100 < s.crit;
        ev.dmg = ev.crit ? s.critDmg : s.dmg;
        const sh = R().shieldPassive && passive(tgt, 'shield');
        if (sh && ev.dmg > 0 && rng() * 100 < sh.chance) { ev.shield = true; ev.dmg = Math.floor((ev.dmg * (100 - sh.reduce)) / 100); }
        ev.dmg = Math.min(ev.dmg, tgt.hp);
        tgt.hp -= ev.dmg;
        if (ev.dmg > 0) dealt.set(att, true);
        if (tgt.hp <= 0) { tgt.alive = false; ev.kill = true; if (tgt.boss) st.bossDefeated = true; }
      }
      ev.tgtHp = tgt.hp;
      events.push(ev);
      st.log.push({ type: 'strike', t: st.turn, ph: st.phase, att: att.uid, tgt: tgt.uid, role, hit: ev.hit, crit: ev.crit, shield: ev.shield, dmg: ev.dmg, hp: tgt.hp, kill: !!ev.kill });
      if (ev.kill && tgt.team === 'player') st.log.push({ type: 'retreat', t: st.turn, unit: tgt.uid, by: att.uid });
    };
    doStrike(a, d, f.a, 'active');
    if (f.d) doStrike(d, a, f.d, 'counter');
    if (f.a.double) doStrike(a, d, f.a, 'follow');
    else if (f.d && f.d.double) doStrike(d, a, f.d, 'counterFollow');
    if (d.ai === 'guard') d.ai = 'charge';
    let exp = null;
    const p = a.team === 'player' ? a : d.team === 'player' ? d : null;
    const e = p === a ? d : a;
    if (p && p.alive) {
      const amt = C.expFor(p, e, dealt.get(p), !e.alive, p === a);
      const before = { lv: p.lv, exp: p.exp };
      exp = { unit: p, amt, before, ups: C.addExp(p, amt, rng, st, 'combat') };
    }
    return { forecast: f, events, exp };
  };

  C.healAmount = (h) => C.atkBase(h) + 10;
  // (x,y) に立った杖持ち h が回復できる相手。rules.selfHeal が ON なら HP が減っている自分自身も含む。
  // 手動操作と自動シミュレーションで共通
  C.healTargets = function (st, h, x, y) {
    if (h.weapon.type !== 'staff') return [];
    if (x === undefined) { x = h.x; y = h.y; }
    return C.alive(st, h.team).filter((a) => a.hp < a.maxhp && (a === h ? !!R().selfHeal : C.inRange(h.weapon, dist(x, y, a.x, a.y))));
  };
  C.doHeal = function (st, h, t, rng) {
    const amt = Math.min(C.healAmount(h), t.maxhp - t.hp);
    t.hp += amt;
    st.log.push({ type: 'heal', t: st.turn, unit: h.uid, tgt: t.uid, amt, src: 'staff' });
    const before = { lv: h.lv, exp: h.exp }, e = X().heal;
    return { amt, exp: { unit: h, amt: e, before, ups: C.addExp(h, e, rng || st.rng, st, 'heal') } };
  };
  C.usePotion = function (st, u) {
    const amt = Math.min(R().potionHeal, u.maxhp - u.hp); u.hp += amt; u.potions--;
    st.log.push({ type: 'potion', t: st.turn, unit: u.uid, amt });
    return amt;
  };
  // 1ユニットの行動終了を記録する。kind: attack | heal | potion | wait | seize、moved: 移動したか
  C.endAction = function (st, u, kind, moved) { st.log.push({ type: 'action', t: st.turn, unit: u.uid, kind, moved: !!moved }); };
  // 戦闘終了を記録する(1回だけ)
  C.finish = function (st, result) { if (!st.result) { st.result = result; st.log.push({ type: 'end', t: st.turn, result }); } };

  // フェイズ開始処理。回復イベントを返す
  C.startPhase = function (st, team) {
    st.phase = team;
    const heals = [];
    st.log.push(team === 'player' ? { type: 'turn', t: st.turn, alive: C.alive(st, 'player').map((u) => u.uid) } : { type: 'enemyPhase', t: st.turn });
    for (const u of C.alive(st, team)) {
      u.acted = false;
      const t = C.terrain(st, u.x, u.y);
      if (t.heal && u.hp < u.maxhp) { const amt = Math.min(Math.ceil(u.maxhp * t.heal), u.maxhp - u.hp); u.hp += amt; heals.push({ unit: u, amt }); st.log.push({ type: 'heal', t: st.turn, unit: u.uid, tgt: u.uid, amt, src: 'terrain' }); }
    }
    if (team === 'player' && R().healPassive) {
      const f = st.units.find((u) => u.alive && passive(u, 'prayer'));
      if (f) for (const u of C.alive(st, 'player')) {
        if (u !== f && dist(u.x, u.y, f.x, f.y) === 1 && u.hp < u.maxhp) { const amt = Math.min(f.passive.heal, u.maxhp - u.hp); u.hp += amt; heals.push({ unit: u, amt }); st.log.push({ type: 'heal', t: st.turn, unit: f.uid, tgt: u.uid, amt, src: 'passive' }); }
      }
    }
    return heals;
  };

  C.spawnReinforcements = function (st) {
    const out = [];
    for (const r of st.stage.reinforce || []) {
      if (r.turn !== st.turn) continue;
      for (const e of r.units) {
        const pos = freeTileNear(st, e[2], e[3]); if (!pos) continue;
        const u = enemyUnit(st, [e[0], e[1], pos[0], pos[1], e[4]], st.stageIdx);
        u.acted = true; st.units.push(u); out.push(u);
      }
    }
    if (out.length) st.log.push({ type: 'reinforce', t: st.turn, units: out.map((u) => u.uid) });
    return out;
  };
  C.pendingReinforce = (st) => (st.stage.reinforce || []).some((r) => r.turn > st.turn);

  // 勝敗判定: 'win' | 'lose' | null
  C.outcome = function (st) {
    const l = C.lord(st);
    if (R().lose === 'all' ? !C.alive(st, 'player').length : !l || !l.alive) return 'lose';
    const o = st.stage.objective;
    if (st.seized) return 'win';
    if (o === 'rout' && !C.alive(st, 'enemy').length && !C.pendingReinforce(st)) return 'win';
    if (o === 'boss' && st.bossDefeated) return 'win';
    if (o === 'survive' && (st.bossDefeated || st.turn > st.stage.turns)) return 'win';
    return null;
  };
  // 制圧は主人公が行う。敗北条件が「全員戦闘不能」で主人公が離脱済みなら誰でも可
  C.canSeize = (st, u) => st.stage.objective === 'seize' && u.team === 'player' && (u.lord || !C.lord(st).alive) && C.terrain(st, u.x, u.y).id === 'throne';
  const lordName = () => S.CHARS[S.CHAR_ORDER.find((id) => S.CHARS[id].lord)].name;
  C.loseText = () => (R().lose === 'all' ? '味方が全員戦闘不能' : `${lordName()}が戦闘不能`);
  C.objectiveText = function (st) {
    const o = st.stage.objective;
    if (o === 'rout') return '敵の全滅';
    if (o === 'boss') return '敵将の撃破';
    if (o === 'survive') return `${st.stage.turns}ターン防衛(残り${Math.max(0, st.stage.turns - st.turn + 1)})`;
    return `${lordName()}で玉座を制圧`;
  };

  // 敵の全攻撃範囲(危険範囲)
  C.threatTiles = function (st, u) {
    const set = new Set();
    const reach = u.ai === 'boss' ? new Map([[key(u.x, u.y), { x: u.x, y: u.y }]]) : C.reachable(st, u);
    for (const n of reach.values()) {
      if (!C.canStop(st, u, n.x, n.y)) continue;
      for (const t of C.rangeTiles(st, n.x, n.y, u.weapon)) set.add(key(t.x, t.y));
    }
    return set;
  };
  C.dangerZone = function (st) {
    const set = new Set();
    for (const e of C.alive(st, 'enemy')) for (const k of C.threatTiles(st, e)) set.add(k);
    return set;
  };

  // 敵AI: {x, y, target, path}
  C.planEnemy = function (st, u) {
    const foes = C.alive(st, u.team === 'enemy' ? 'player' : 'enemy');
    const reach = u.ai === 'boss' ? new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: null }]]) : C.reachable(st, u);
    let best = null;
    for (const n of reach.values()) {
      if (!C.canStop(st, u, n.x, n.y)) continue;
      const tt = C.terrain(st, n.x, n.y);
      for (const f of foes) {
        if (!C.inRange(u.weapon, dist(n.x, n.y, f.x, f.y))) continue;
        const fc = C.forecast(st, u, f, n.x, n.y);
        const hits = fc.a.double ? 2 : 1;
        const expd = (fc.a.dmg * hits * fc.a.hit) / 100;
        if (expd <= 0) continue;
        let score = expd + (fc.a.dmg * hits >= f.hp ? (40 * fc.a.hit) / 100 : 0);
        if (fc.d) score -= ((fc.d.dmg * fc.d.hit) / 100) * 0.4; else score += 3;
        score += tt.def + tt.avo / 10 + (f.lord ? 2 : 0) - n.cost * 0.01;
        if (!best || score > best.score) best = { score, x: n.x, y: n.y, target: f };
      }
    }
    if (best) return { x: best.x, y: best.y, target: best.target, path: C.pathTo(reach, best.x, best.y) };
    if (u.ai !== 'charge' || !foes.length) return { x: u.x, y: u.y, target: null, path: [] };
    // 最も近い相手へ向かう(ユニットを無視した距離場を使う)
    const field = C.reachable(st, u, { unlimited: true, ignoreUnits: true });
    let tgt = null, td = Infinity;
    for (const f of foes) { const n = field.get(key(f.x, f.y)); if (n && n.cost < td) { td = n.cost; tgt = f; } }
    if (!tgt) return { x: u.x, y: u.y, target: null, path: [] };
    const proxy = { x: tgt.x, y: tgt.y, mov: 999, team: u.team, armor: u.armor };
    const fromT = C.reachable(st, proxy, { unlimited: true, ignoreUnits: true });
    let bt = null, bd = Infinity;
    for (const n of reach.values()) {
      if (!C.canStop(st, u, n.x, n.y)) continue;
      const f = fromT.get(key(n.x, n.y)); if (!f) continue;
      const v = f.cost + n.cost * 0.001;
      if (v < bd) { bd = v; bt = n; }
    }
    if (!bt) return { x: u.x, y: u.y, target: null, path: [] };
    return { x: bt.x, y: bt.y, target: null, path: C.pathTo(reach, bt.x, bt.y) };
  };

  // 戦闘中の成長をロスターに書き戻す
  C.syncRoster = function (st, roster) {
    for (const r of roster) {
      const u = st.units.find((x) => x.uid === r.id); if (!u) continue;
      r.lv = u.lv; r.exp = u.exp; S.STAT_KEYS.forEach((k) => { r[k] = u[k]; });
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
