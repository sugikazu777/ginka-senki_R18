/**
 * SLG LAB の画面を、共通戦闘エンジン(battle-pc/src/engine)で動かすための入口(ブラウザ用)。
 * `npm run lab:bundle` が lab/ginka-slg-lab-v0.3.0/js/engine.bundle.js に書き出す。製品のビルドには含めない。
 *
 * LAB の画面(js/ui.js・js/labui.js)は、グローバルな SRPG の Config / core / lab を使う。
 * ここでは LAB 互換層(tools/lab/compat/legacy-global.ts)で同じ形の SRPG を共通エンジンの上に作り、
 * 画面だけが使うデータ(立ち絵・背景・会話の文・ボスの台詞など)を、先に読み込んだ js/data.js・js/data_ext.js から引き継ぐ。
 *
 * 読み込む順: js/data.js → js/data_ext.js → js/engine.bundle.js → js/preset_v6.js〜v8.js → js/labui.js → js/ui.js
 * LAB 自身の戦闘コード(js/config.js・core.js・lab.js)は、画面では使わない(照合用の原本として残す)。
 */
import { NSTAGE_MAX, baseStage, extended } from '../../../src/engine/index.ts';
import { createLegacyGlobal } from '../compat/legacy-global.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const G = globalThis as any;
const DATA = G.SRPG;
if (!DATA || !DATA.STAGES || !DATA.EXT) throw new Error('engine.bundle.js の前に js/data.js と js/data_ext.js を読み込んでください');

const S = createLegacyGlobal() as any;
const K = S.Config;

// 画面だけが使うデータ(戦闘の計算には使わない)を引き継ぐ。戦闘のデータは共通エンジンのものを使う
for (const k of Object.keys(DATA)) if (!(k in S)) S[k] = DATA[k];
const storyOf = (i: number) => (i < DATA.STAGES.length ? DATA.STAGES[i] : DATA.EXT.STAGES[i - DATA.STAGES.length]) || {};
const bossLines = (id: string) => DATA.BOSSES[id] || DATA.EXT.BOSSES[id] || {};

// LAB の Config・core にあって、互換層に無いもの(画面が使う)
Object.assign(K, { NSTAGE: 6, NSTAGE_MAX, extended, baseStage });
S.core.milestone = () => S.CFG.rules.weaponMight === 'milestone';

K.APP_VERSION = '0.5.0';
K.ENGINE = 'common-engine'; // 画面の戦闘は共通エンジン(battle-pc/src/engine)で動いている
K.STORE_KEY = 'ginka_slg_lab_config_v040'; // 設定の形は v0.4.0 と同じなので、保存内容を引き継ぐ
K.DEFAULT_PRESET = 'ginka_base';
K.registerPreset = function (name: string, label: string, cfg: any, makeDefault?: boolean) {
  K.PRESETS[name] = () => { const o = Object.assign(JSON.parse(JSON.stringify(cfg)), { preset: name }); delete o.basedOn; return o; };
  K.PRESET_LABELS[name] = label;
  if (makeDefault) K.DEFAULT_PRESET = name;
};
K.loadStored = function () {
  try {
    const raw = G.localStorage && G.localStorage.getItem(K.STORE_KEY);
    if (raw) {
      const v = K.validate(JSON.parse(raw));
      if (v.ok) return K.PRESETS[v.cfg.preset] ? K.validate(K.preset(v.cfg.preset)).cfg : v.cfg;
    }
  } catch { /* 壊れた保存データは無視 */ }
  return K.validate(K.preset(K.DEFAULT_PRESET)).cfg;
};
K.store = function (cfg: unknown) { try { G.localStorage.setItem(K.STORE_KEY, JSON.stringify(cfg)); return true; } catch { return false; } };

// 設定を差し替えるたびに、会話の文とボスの台詞を足す(設定に書いてあればそちらを使う)
const applyEngine = K.apply;
K.apply = function (cfg: unknown) {
  const out = applyEngine(cfg);
  S.STAGES.forEach((st: any, i: number) => { const src = storyOf(i); if (st.intro === undefined) st.intro = src.intro || []; if (st.outro === undefined) st.outro = src.outro || []; });
  for (const [id, b] of Object.entries<any>(S.BOSSES)) { const src = bossLines(id); if (b.pre === undefined) b.pre = src.pre; if (b.death === undefined) b.death = src.death; }
  return out;
};
K.apply(K.preset('ginka_base'));
G.SRPG = S;
