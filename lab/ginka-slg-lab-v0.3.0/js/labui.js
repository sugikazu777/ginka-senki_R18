// 設定画面と、設定JSON・レビュー用データの出力ダイアログ。
// ゲーム画面(#game)の拡大縮小の外に置いた普通のHTMLなので、スマホでもそのままの文字サイズで操作できる。
// 変更は入力のたびに検証して localStorage に保存し、次に章を開始(やり直し)した時にゲームへ反映される。
(function () {
  const S = window.SRPG, K = S.Config;
  const U = (S.labui = {});
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const STAT = ['HP', '攻撃', '技', '速さ', '防御', '魔防'];
  let work = null, tab = 'preset', errs = [], note = '';

  // ---------- ファイル保存・共有・コピー(スマホ対応) ----------
  function download(name, text) {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function share(name, text) {
    if (!navigator.share) return '共有はこのブラウザでは使えません。「ファイルに保存」か「コピー」を使ってください';
    try {
      const f = new File([text], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: name });
      else await navigator.share({ title: name, text });
      return '共有しました';
    } catch (e) { return e && e.name === 'AbortError' ? '共有をやめました' : '共有できませんでした。「ファイルに保存」か「コピー」を使ってください'; }
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return 'コピーしました'; } catch (e) { /* 下の方法で試す */ }
    const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } t.remove();
    return ok ? 'コピーしました' : 'コピーできませんでした。下の欄を長押しして全選択してください';
  }

  // 出力ダイアログ。getData(withLog) がオブジェクトを返す。hasLog=false ならログの選択肢を出さない
  U.openExport = function (title, getData, baseName, hasLog) {
    const box = $('labExport'); let withLog = true, text = '';
    const pretty = hasLog === false;
    const build = () => { text = JSON.stringify(getData(withLog), null, pretty ? 1 : 0); };
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
    const name = `${baseName}_${stamp}.json`;
    const draw = (status) => {
      build();
      box.innerHTML = `<div class="lab-in"><div class="lab-head"><h2>${esc(title)}</h2><button id="xClose">閉じる</button></div>
        <div class="lab-note">ファイル名 <b>${esc(name)}</b>(約 ${Math.max(1, Math.round(text.length / 1024))} KB)。AI(GPT・Gemini など)へは、保存したファイルを添付するか、コピーして貼り付けてください。このアプリから外部へ自動送信はしません。</div>
        ${hasLog === false ? '' : `<label class="lab-rule"><span>戦闘ログを含める<small>外すと集計結果と設定だけになり、貼り付けやすい大きさになります</small></span><input type="checkbox" id="xLog" ${withLog ? 'checked' : ''}></label>`}
        <div class="lab-row"><button class="primary" id="xSave">ファイルに保存</button><button id="xShare">共有</button><button id="xCopy">コピー</button><span class="lab-ok" id="xStatus">${esc(status || '')}</span></div>
        <textarea readonly id="xText"></textarea><div class="lab-sub">${text.length > 6000 ? '上の欄は先頭の一部だけを表示しています(保存・共有・コピーは全文)。' : ''}</div></div>`;
      $('xText').value = text.length > 6000 ? text.slice(0, 6000) + '\n…' : text;
      $('xClose').onclick = () => { box.classList.add('hidden'); S.labOpen = !$('lab').classList.contains('hidden'); };
      if ($('xLog')) $('xLog').onchange = (e) => { withLog = e.target.checked; draw(); };
      $('xSave').onclick = () => { download(name, text); $('xStatus').textContent = '保存しました(ダウンロード先を確認してください)'; };
      $('xShare').onclick = async () => { $('xStatus').textContent = await share(name, text); };
      $('xCopy').onclick = async () => { $('xStatus').textContent = await copy(text); };
    };
    draw(); box.classList.remove('hidden'); box.scrollTop = 0; S.labOpen = true;
  };

  // ---------- 設定の編集 ----------
  const getPath = (path) => path.split('.').reduce((o, k) => o[k], work);
  function setPath(path, v) { const ks = path.split('.'); let o = work; for (const k of ks.slice(0, -1)) o = o[k]; o[ks[ks.length - 1]] = v; }
  function markCustom() { if (work.preset !== 'custom') { work.basedOn = work.preset; work.preset = 'custom'; work.label = '自由編集'; } }
  // 検証して、問題がなければ保存する
  function commit(msg) {
    const v = K.validate(work); errs = v.errors;
    if (v.ok) { K.store(v.cfg); note = msg || '保存しました。次に章を開始(やり直し)した時から反映されます'; } else note = '';
    status();
  }
  function status() {
    const el = $('labStatus'); if (!el) return;
    el.innerHTML = errs.length ? `<div class="lab-err">入力に問題があるため、まだ保存していません(直前に保存した内容が使われます)\n・${errs.slice(0, 8).map(esc).join('\n・')}${errs.length > 8 ? `\n…ほか ${errs.length - 8} 件` : ''}</div>` : note ? `<div class="lab-ok">✓ ${esc(note)}</div>` : '';
    $('labPreset').textContent = `${work.preset}${work.basedOn ? `(${work.basedOn} を編集)` : ''}`;
  }
  // 外から読み込んだ設定: 内蔵プリセットと完全に同じならその名前のまま、違えば custom にする
  function adopt(cfg) {
    const p = K.PRESETS[cfg.preset] ? JSON.stringify(K.validate(K.preset(cfg.preset)).cfg) : null;
    if (p !== JSON.stringify(cfg)) { if (cfg.preset !== 'custom') { cfg.basedOn = cfg.preset; cfg.preset = 'custom'; cfg.label = '自由編集'; } }
    work = cfg;
  }
  function importText(text, from) {
    let raw; try { raw = JSON.parse(text.replace(/^﻿/, '')); } catch (e) { errs = [`JSONとして読めません: ${e.message}`]; note = ''; status(); return false; }
    const v = K.validate(raw);
    if (!v.ok) { errs = v.errors; note = ''; status(); return false; }
    adopt(v.cfg); errs = []; K.store(work); note = `${from}を読み込んで保存しました(${work.preset})`; render(); return true;
  }

  const num = (path, label, min, max) => `<label>${esc(label)}<input type="number" inputmode="numeric" data-p="${path}" value="${esc(getPath(path))}" min="${min}" max="${max}" step="1"></label>`;

  function tabPreset() {
    const g = S.game, n = g.history.length;
    return `<div class="lab-sec"><h3>プリセットへ戻す<small>現在の編集内容は上書きされます</small></h3>
        <div class="lab-row">${Object.keys(K.PRESETS).map((k) => `<button data-preset="${k}">${esc(K.PRESET_LABELS[k])}</button>`).join('')}</div>
        <div class="lab-sub">orig_fable=原版の加入順・能力値・戦闘ルール(比較基準)/ ginka_base=銀花戦記の六人と加入順、ルールは原版のまま / ginka_patch_v1=味方必中・敵必殺なし・能動攻撃時のみ追撃 / custom=このプリセットを編集した状態(値を変えると自動で custom になります)</div></div>
      <div class="lab-sec"><h3>設定JSON</h3>
        <div class="lab-row"><button class="primary" data-act="exportCfg">設定JSONを出力(保存・共有・コピー)</button><button data-act="pickFile">JSONファイルを読み込む</button><input type="file" id="labFile" accept=".json,application/json,text/plain" style="display:none"></div>
        <div class="lab-sub">出力したファイルは CLI でそのまま使えます: <code>node tools/sim.js --config 保存したファイル.json</code>。貼り付けて読み込む場合は「JSON」タブへ。</div></div>
      <div class="lab-sec"><h3>レビュー用データ<small>AIに渡す試遊記録</small></h3>
        <div class="lab-row"><button data-act="reviewLast" ${g.lastReview ? '' : 'disabled'}>直前の戦闘を出力</button><button data-act="reviewAll" ${n ? '' : 'disabled'}>記録済みの ${n} 戦闘をまとめて出力</button><button data-act="reviewClear" ${n ? '' : 'disabled'}>記録を消去</button></div>
        <div class="lab-sub">戦闘が終わるたびに自動で記録します(直近12戦闘まで)。設定・シード・開始/終了ロスター・戦闘ログ・集計結果が1つのJSONに入ります。</div></div>
      <div class="lab-sec"><h3>セーブデータ</h3>
        <div class="lab-row"><button data-act="clearSave" ${g.hasSave() ? '' : 'disabled'}>通しプレイのセーブを消去</button></div>
        <div class="lab-sub">通しプレイ中に能力値や加入時レベルを変えても、すでに加入しているキャラの育成結果は変わりません(新しく加入するキャラと、移動力・武器・戦闘ルールには反映されます)。能力値の変更を最初から試すには、通しプレイを第1話から始めるか、章別テストを使ってください。</div></div>`;
  }

  function tabChars() {
    return `<div class="lab-note">能力値は「基準レベル」時点の値です。加入時レベルが基準レベルより高いキャラには、その差のぶんの成長が固定成長式で加算されます。成長率・加入話・加入時レベル・パッシブは「JSON」タブで変更できます。</div>` + work.order.map((id) => {
      const c = work.chars[id], b = `chars.${id}`, p = c.passive;
      if (work.rules.weaponMight === 'milestone' && !Array.isArray(c.powBonus)) c.powBonus = [0, 0, 0]; // 入力欄を出すため(保存されるのは値を変えた時)
      const ov = c.weapons.map((w, i) => (w.range || w.counter ? `${i + 1}段階目「${w.name}」は個別指定(能動 ${(w.range || c.range).join('-')}・反撃 ${(w.counter || c.counter).join('-')})` : '')).filter(Boolean);
      return `<div class="lab-sec"><h3>${esc(c.name)}<small>${esc(id)}・${esc(c.cls)}・第${c.joinStage}話加入 Lv${c.joinLv}(基準 Lv${c.baseLv})${c.lord ? '・主人公' : ''}</small></h3>
        <div class="lab-grid">${STAT.map((n, i) => num(`${b}.base.${i}`, i === 1 ? '攻撃基礎値' : n, i === 0 ? 1 : 0, i === 0 ? 999 : 99)).join('')}${num(`${b}.mov`, '移動力', 1, 15)}</div>
        <div class="lab-grid">${work.rules.weaponMight === 'milestone'
    ? ['第1〜2話', '第3〜4話', `第5〜${work.stages.length}話`].map((t, i) => num(`${b}.powBonus.${i}`, `節目の加算 ${t}`, 0, 99)).join('')
    : c.weapons.map((w, i) => num(`${b}.weapons.${i}.mt`, `威力${i + 1} ${w.name}`, 0, 99)).join('')}</div>
        <div class="lab-grid">${num(`${b}.range.0`, '能動射程 最小', 1, 9)}${num(`${b}.range.1`, '能動射程 最大', 1, 9)}${num(`${b}.counter.0`, '反撃射程 最小', 1, 9)}${num(`${b}.counter.1`, '反撃射程 最大', 1, 9)}</div>
        <div class="lab-sub">${ov.length ? `※ ${esc(ov.join(' / '))}。上の射程を変更すると全段階に同じ値が入ります。<br>` : ''}成長率% [${c.grow.join(', ')}]${p ? `・パッシブ「${esc(p.name || p.id)}」${esc(K.passiveDesc(p))}` : ''}${c.weapons[0].type === 'staff' ? '・杖の「能動射程」は回復の届く距離' : ''}</div></div>`;
    }).join('');
  }

  const RULES = [
    ['doubleMode', '二回攻撃', '速さの差が条件を満たした側が追撃する', [['both', '能動・反撃の双方'], ['active', '能動攻撃時のみ'], ['none', 'なし']]],
    ['doubleSpd', '追撃条件(速さの差)', '相手より速さがこの値以上高いと追撃', 'num', 1, 99],
    ['playerDouble', '味方の追撃', '', 'bool'], ['enemyDouble', '敵の追撃', '', 'bool'],
    ['playerSureHit', '味方必中', 'ONにすると三すくみの命中補正・狙撃・敵の地形回避は味方の攻撃に対して無効になります', 'bool'],
    ['playerEvade', '味方回避', 'OFFにすると敵の攻撃は必ず当たります', 'bool'],
    ['playerCrit', '味方必殺', '', 'bool'], ['enemyCrit', '敵必殺', '', 'bool'],
    ['critMult', '必殺倍率', '', 'num', 1, 10, 0.5],
    ['critOrder', '必殺計算順', '', [['after', '防御減算後 (攻撃−防御)×倍率'], ['before', '防御減算前 攻撃×倍率−防御']]],
    ['triangle', '三すくみ', '剣>斧>槍>剣。有利側は威力+1・命中+15', 'bool'],
    ['growth', '成長方式', '固定=成長率×レベル差の切り捨て(docs/CONFIG.md)', [['random', '原版ランダム'], ['fixed', '固定']]],
    ['weaponMight', '武器の威力', '「攻撃力に統合」では武器の威力を使わず、キャラクターごとの「節目の加算」を第3話・第5話から攻撃力に足します(敵の兵種は第3話から)', [['equip', '武器の威力を使う(v0.2.0 まで)'], ['milestone', '攻撃力に統合(話の節目で加算)']]],
    ['autoWeapon', '自動武器更新', '第3話・第5話で武器(攻撃力に統合の時は、命中・必殺・射程の型と節目の加算)が1段階上がる。OFFなら1段階目のまま', 'bool'],
    ['healPassive', '回復パッシブ', '自軍ターン開始時の隣接回復', 'bool'], ['shieldPassive', '盾パッシブ', '確率でダメージ軽減', 'bool'],
    ['fionaZoc', 'フィオナの常時ZOC', 'フィオナの上下左右4マスに入った敵はそこで移動終了(攻撃は可能)。ZOC内から動き始める敵は離脱できます', 'bool'],
    ['selfHeal', 'エリスの自己回復', 'HPが減っていれば杖で自分自身も回復できる(回復量・経験値・行動消費は通常の回復と同じ)', 'bool'],
    ['art', '奥義(実験)', '1戦闘に1回、味方それぞれの大技を使える。乱数を使わず必ず効く。号令(再行動)・不落の大盾(隣をかばう)・聖域の祈り(範囲回復)・流星の矢(射程4・反撃なし)・紅蓮(十字の範囲攻撃)・紅椿(必ず必殺)', 'bool'],
    ['flank', '挟み撃ち(実験)', '狙った相手の隣に、攻撃する側の味方がもう1人いると、命中+10・ダメージ+2。味方だけ(敵には効かない)', 'bool'],
    ['link', '連携攻撃(実験)', '味方が自分から攻撃した後、相手に武器が届く別の味方1人が追い打ち(必ず当たる・通常の半分のダメージ・反撃なし)', 'bool'],
    ['support', '支援(実験)', '2マス以内の味方との絆の段階×5だけ命中・回避が上がる。隣で3回戦うと絆が1段階上がる(最大A)。第6話から絆C、第11話から絆Bで始まる', 'bool'],
    ['combo', '合体奥義(実験)', '隣のまだ動いていない味方と2人で、必ず当たる攻撃を1回ずつ(反撃なし)。2人とも奥義を使ったことになる。奥義(実験)も ON の時だけ', 'bool'],
    ['art2', '奥義の改訂版(ART2・実験)', 'ON で個人奥義が改訂版になる(流星一閃=射程1〜4・攻撃後に移動2の再移動、紅蓮の魔方陣=空きマスも中心にできる十字70%、紅椿=次の敵フェイズの終わりまでの構え、不落の白百合)。OFF なら上の「奥義」のまま。奥義(実験)も ON の時だけ', 'bool'],
    ['combo2', '合体奥義の改訂版(ART2・実験)', 'ON で合体奥義が15組それぞれの技になる(銀花流星・祈りの剣・白銀の誓剣ほか)。個人奥義と使用権は共通。OFF なら上の「合体奥義」のまま。奥義(実験)も ON の時だけ', 'bool'],
    ['camelliaCap', '紅椿の確定回避の上限(ART2)', '構えの間に必ず回避する回数。空欄か0=無制限(R3)、1=R1、2=R2', 'num', 0, 9],
    ['guardSwap', '守りの交代(実験)', '敵が味方を攻撃した時、HPの多い隣の味方が25%で代わりに受ける', 'bool'],
    ['lose', '敗北条件', '', [['lord', '主人公離脱'], ['all', '味方全員戦闘不能']]],
    ['potionHeal', '傷薬の回復量', '', 'num', 0, 99],
    ['story', '会話シーン(ADV)', '原版の会話は名前・加入順が原版のままです', [['none', '再生しない'], ['orig', '原版の会話を再生']]],
  ];
  function tabRules() {
    const r = work.rules;
    const rows = RULES.map(([k, label, hint, type, a, b, step]) => {
      const p = `rules.${k}`, head = `<span>${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span>`;
      if (type === 'bool') return `<label class="lab-rule">${head}<input type="checkbox" data-p="${p}" ${r[k] ? 'checked' : ''}></label>`;
      if (type === 'num') return `<label class="lab-rule">${head}<input type="number" inputmode="decimal" data-p="${p}" value="${esc(r[k] === undefined || r[k] === null ? '' : r[k])}" min="${a}" max="${b}" step="${step || 1}"></label>`;
      return `<label class="lab-rule">${head}<select data-p="${p}">${type.map(([v, t]) => `<option value="${v}" ${r[k] === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    }).join('');
    const pot = `<div class="lab-rule"><span>傷薬の所持数(1人あたり)<small>第1話〜第${r.potionCount.length}話</small></span><div class="lab-six">${r.potionCount.map((v, i) => `<input type="number" inputmode="numeric" data-p="rules.potionCount.${i}" value="${esc(v)}" min="0" max="9" title="第${i + 1}話">`).join('')}</div></div>`;
    return `<div class="lab-sec"><h3>戦闘ルール</h3>${rows}${pot}</div><div class="lab-note">MP・固有技は未実装です。経験値の計算式(exp)、敵の能力値・配置・増援・勝利条件(stages / bosses / enemyClasses)は「JSON」タブで編集できます。</div>`;
  }

  function tabJson() {
    return `<div class="lab-note">設定の全項目です。編集して「この内容を適用」を押すと検証のうえ保存します。ほかの端末で出力したJSONを貼り付けて読み込むこともできます。項目の説明は docs/CONFIG.md。</div>
      <div class="lab-row"><button class="primary" data-act="applyJson">この内容を適用</button><button data-act="resetJson">編集前に戻す</button></div>
      <textarea id="labJson" spellcheck="false"></textarea>`;
  }

  function render() {
    const box = $('lab');
    box.innerHTML = `<div class="lab-in"><div class="lab-head"><h2>設定<small id="labPreset"></small></h2><button class="primary" id="labClose">閉じる</button></div>
      <div class="lab-note">銀花戦記 SLG LAB v${K.APP_VERSION}(設定スキーマ ${K.SCHEMA})。値を変えるとその場で保存され、<b>次に章を開始・やり直しした時</b>から反映されます。戦闘の途中でルールが変わることはありません。</div>
      <div class="lab-tabs">${[['preset', 'プリセット・入出力'], ['chars', 'キャラクター'], ['rules', '戦闘ルール'], ['json', 'JSON']].map(([k, t]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div id="labStatus"></div>
      <div id="labBody">${tab === 'preset' ? tabPreset() : tab === 'chars' ? tabChars() : tab === 'rules' ? tabRules() : tabJson()}</div></div>`;
    if (tab === 'json') $('labJson').value = JSON.stringify(work, null, 1);
    $('labClose').onclick = close;
    status();
  }
  function close() { $('lab').classList.add('hidden'); S.labOpen = false; S.game.refreshTitle(); }

  U.openSettings = function () { work = K.loadStored(); errs = []; note = ''; S.labOpen = true; render(); const b = $('lab'); b.classList.remove('hidden'); b.scrollTop = 0; };

  const lab = $('lab');
  lab.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.tab) { if (errs.length) work = K.loadStored(); errs = []; note = ''; tab = t.dataset.tab; render(); lab.scrollTop = 0; return; }
    if (t.dataset.preset) {
      if (work.preset === 'custom' && !window.confirm(`編集中の内容を捨てて ${t.dataset.preset} に戻します。よろしいですか?`)) return;
      work = K.validate(K.preset(t.dataset.preset)).cfg; errs = []; K.store(work); note = `${t.dataset.preset} に戻して保存しました`; render(); return;
    }
    const act = t.dataset.act, g = S.game;
    if (act === 'exportCfg') U.openExport('設定JSON', () => K.loadStored(), `ginka_slg_lab_config_${work.preset}`, false);
    else if (act === 'pickFile') $('labFile').click();
    else if (act === 'reviewLast') g.exportLast();
    else if (act === 'reviewAll') g.exportHistory();
    else if (act === 'reviewClear') { if (window.confirm('記録済みのレビュー用データを消去します。よろしいですか?')) { g.clearHistory(); note = '記録を消去しました'; render(); } }
    else if (act === 'clearSave') { if (window.confirm('通しプレイのセーブを消去します。よろしいですか?')) { g.clearSave(); note = 'セーブを消去しました'; render(); } }
    else if (act === 'applyJson') importText($('labJson').value, '貼り付けたJSON');
    else if (act === 'resetJson') { work = K.loadStored(); errs = []; note = ''; render(); }
  });
  lab.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'labFile') { const f = t.files && t.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => importText(String(rd.result), `ファイル「${f.name}」`); rd.readAsText(f); t.value = ''; return; }
    const p = t.dataset.p; if (!p) return;
    let v;
    if (t.type === 'checkbox') v = t.checked; else if (t.type === 'number') v = t.value.trim() === '' ? null : Number(t.value); else v = t.value;
    setPath(p, v); markCustom();
    // 画面で射程を変えたら、武器ごとの個別指定は消して全段階に同じ射程を使う
    const m = /^chars\.([^.]+)\.(range|counter)\./.exec(p);
    if (m) work.chars[m[1]].weapons.forEach((w) => { delete w[m[2]]; });
    commit();
    t.classList.toggle('bad', errs.length > 0 && t.type === 'number');
  });
})();
