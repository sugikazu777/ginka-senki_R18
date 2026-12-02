// 戦闘ログの集計と、AIレビュー用データの組み立て。ブラウザと CLI の両方で使う(描画には依存しない)。
(function (G) {
  const S = G.SRPG, C = S.core, K = S.Config;
  const L = (S.lab = {});
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const r1 = (v) => Math.round(v * 10) / 10;

  // 戦闘開始時点のスナップショット(終了後にレビュー用データへ入れる)
  L.begin = function (st, roster, mode) {
    st.meta = {
      mode: mode || 'chapter', startedAt: new Date().toISOString(),
      startRoster: clone(roster.filter((r) => st.units.some((u) => u.uid === r.id))),
      enemies: st.units.filter((u) => u.team === 'enemy').map(unitInfo),
    };
  };
  function unitInfo(u) {
    return { uid: u.uid, name: u.name, cls: u.cls, lv: u.lv, hp: u.maxhp, pow: u.pow, skl: u.skl, spd: u.spd, def: u.def, res: u.res, mov: u.mov, weapon: u.weapon.name, range: [u.weapon.rmin, u.weapon.rmax], ai: u.ai, ...(S.core.milestone() ? { powBonus: u.bonus || 0 } : {}) };
  }
  L.rosterNow = function (st) {
    return st.units.filter((u) => u.team === 'player').map((u) => ({ id: u.id, lv: u.lv, exp: u.exp, maxhp: u.maxhp, pow: u.pow, skl: u.skl, spd: u.spd, def: u.def, res: u.res, hp: u.hp, alive: u.alive, potions: u.potions }));
  };

  // ログから章別・キャラ別の指標を作る。出撃していない(未加入の)キャラは含めない
  L.aggregate = function (st) {
    const ids = st.units.filter((u) => u.team === 'player').map((u) => u.uid);
    const isP = (uid) => ids.includes(uid);
    const z = () => ({ opportunities: 0, activeAttacks: 0, counterAttacks: 0, followUps: 0, attackRate: 0, hits: 0, misses: 0, crits: 0, evaded: 0, dmgDealt: 0, dmgTaken: 0, kills: 0, killShare: 0, exp: 0, expShare: 0, levelUps: 0, heals: 0, healAmount: 0, passiveHealAmount: 0, potions: 0, moveOnly: 0, fullWait: 0, defeated: 0 });
    const per = {}; ids.forEach((id) => { per[id] = z(); });
    const acted = {}; // turn -> Set(uid) 待機以外か移動を伴う行動をした
    const any = {};   // turn -> Set(uid) 何らかの行動記録がある
    const phaseDone = new Set();
    const turns = [];
    for (const e of st.log) {
      if (e.type === 'turn') turns.push(e);
      else if (e.type === 'enemyPhase') phaseDone.add(e.t);
      else if (e.type === 'action') {
        (any[e.t] = any[e.t] || new Set()).add(e.unit);
        if (e.kind !== 'wait' || e.moved) (acted[e.t] = acted[e.t] || new Set()).add(e.unit);
        if (e.kind === 'wait' && e.moved) per[e.unit].moveOnly++;
      } else if (e.type === 'strike') {
        if (isP(e.att)) {
          const p = per[e.att];
          if (e.role === 'active') p.activeAttacks++; else if (e.role === 'counter') p.counterAttacks++; else p.followUps++;
          if (e.hit) p.hits++; else p.misses++;
          if (e.crit) p.crits++;
          p.dmgDealt += e.dmg; if (e.kill) p.kills++;
        } else if (isP(e.tgt)) { per[e.tgt].dmgTaken += e.dmg; if (!e.hit) per[e.tgt].evaded++; }
      } else if (e.type === 'exp') { per[e.unit].exp += e.amt; }
      else if (e.type === 'levelup') per[e.unit].levelUps++;
      else if (e.type === 'heal') { if (e.src === 'staff') { per[e.unit].heals++; per[e.unit].healAmount += e.amt; } else if (e.src === 'passive') per[e.unit].passiveHealAmount += e.amt; }
      else if (e.type === 'potion') per[e.unit].potions++;
      else if (e.type === 'retreat') per[e.unit].defeated++;
    }
    // 行動機会: 生存して迎えた自軍ターン数。戦闘が途中で終わった最終ターンは、実際に行動した分だけ数える
    for (const t of turns) for (const id of t.alive) {
      if (!per[id]) continue;
      const done = phaseDone.has(t.t);
      if (!done && !(any[t.t] && any[t.t].has(id))) continue;
      per[id].opportunities++;
      if (!(acted[t.t] && acted[t.t].has(id))) per[id].fullWait++;
    }
    const sum = (k) => ids.reduce((a, id) => a + per[id][k], 0);
    const totalKills = sum('kills'), totalExp = sum('exp');
    for (const id of ids) {
      const p = per[id], u = st.units.find((x) => x.uid === id), s0 = st.meta && st.meta.startRoster.find((r) => r.id === id);
      p.attackRate = p.opportunities ? r1((p.activeAttacks / p.opportunities) * 100) : 0;
      p.killShare = totalKills ? r1((p.kills / totalKills) * 100) : 0;
      p.expShare = totalExp ? r1((p.exp / totalExp) * 100) : 0;
      p.lvStart = s0 ? s0.lv : u.lv; p.lvEnd = u.lv;
      p.statGain = s0 ? S.STAT_KEYS.map((k) => u[k] - s0[k]) : null; // [HP, 攻撃, 技, 速さ, 防御, 魔防]
      p.hpEnd = u.hp; p.aliveEnd = u.alive;
    }
    const enemies = st.units.filter((u) => u.team === 'enemy');
    return {
      result: st.result || C.outcome(st) || 'unfinished', turns: st.turn,
      playerUnits: ids.length, enemiesTotal: enemies.length, enemiesDefeated: enemies.filter((u) => !u.alive).length,
      totalDmgDealt: sum('dmgDealt'), totalDmgTaken: sum('dmgTaken'), totalExp, perChar: per,
    };
  };

  // AIレビュー用データ(1戦闘ぶん)。withLog=false でログを省いて軽くできる
  L.review = function (st, withLog) {
    const cfg = S.CFG, m = st.meta || {};
    const out = {
      kind: 'ginka-slg-lab-review', appVersion: K.APP_VERSION, schema: K.SCHEMA,
      preset: cfg.preset, basedOn: cfg.basedOn || null, exportedAt: new Date().toISOString(),
      mode: m.mode || null, stage: st.stageIdx + 1, stageTitle: st.stage.title, objective: st.stage.objective, seed: st.seed,
      result: st.result || C.outcome(st) || 'unfinished', turns: st.turn,
      startRoster: m.startRoster || null, endRoster: L.rosterNow(st), enemies: m.enemies || null,
      summary: L.aggregate(st),
      logLegend: 'strike.role: active=能動攻撃 / counter=反撃 / follow=能動側の追撃 / counterFollow=反撃側の追撃。action.kind: attack|heal|potion|wait|seize(moved=移動を伴う)。heal.src: staff|passive|terrain。敵のuidは「兵種#通し番号」',
      log: withLog === false ? undefined : st.log,
      config: cfg,
    };
    return out;
  };
  // 複数戦闘(通しプレイなど)をまとめる。設定は先頭に1回だけ入れる
  L.bundle = function (reviews) {
    const cfgs = reviews.map((r) => JSON.stringify(r.config));
    const same = cfgs.every((c) => c === cfgs[0]);
    return {
      kind: 'ginka-slg-lab-review-bundle', appVersion: K.APP_VERSION, schema: K.SCHEMA, exportedAt: new Date().toISOString(),
      preset: reviews[0] ? reviews[0].preset : null, config: same && reviews[0] ? reviews[0].config : undefined,
      battles: reviews.map((r) => { if (!same) return r; const o = Object.assign({}, r); delete o.config; return o; }),
    };
  };

  if (typeof module !== 'undefined') module.exports = L;
})(typeof globalThis !== 'undefined' ? globalThis : window);
