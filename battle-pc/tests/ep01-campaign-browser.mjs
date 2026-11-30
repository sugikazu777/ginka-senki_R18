/**
 * 第1話: キャンペーンの保存(Phase 4-3)を、実際のブラウザの localStorage で確かめる(ローカル実行)。
 *   開発サーバーを起動してから実行する:
 *     npm run dev -- --port 4194 --strictPort
 *     node tests/ep01-campaign-browser.mjs      (EP01_BASE でサーバーを指定)
 *
 *  1. 更新前のセーブ(第1話のキーだけ)から再開 → 戦闘に勝利 → ADV へ戻る。成長が1回だけ確定し、開き直しても場面5から
 *  2. ADV のページから戦闘のページへの移動(場面7のセーブ)
 *  3. クリア後に「はじめから」→ 再プレイになり、正規の記録は変わらない
 *  4. 別の話の再プレイが途中の時は確認が出る。断ると何も変わらない。了承すると、その再プレイを終えて始まる
 *  5. キャンペーンのキーへ書けなかった時、次に開いた時に取り戻す
 *  6. 第2話のセーブは1文字も変わらない
 */
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

const base = process.env.EP01_BASE || 'http://127.0.0.1:4194';
const K1 = 'ginka.ep01.v1', K2 = 'ginka.ep02.v1', KC = 'ginka.campaign.v1';
const EP01 = 'ep01-east-farm';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const ep02Save = JSON.stringify({ scene: 2, line: 3, mode: 'adv', ch2_battle_healed: false, event: 'story' });
const ep02Clear = JSON.stringify({ scene: 6, line: 0, mode: 'clear', ch2_battle_healed: true, event: 'story' });
const done = [];

async function session(run) {
  const context = await browser.newContext({ viewport: { width: 1672, height: 941 } });
  // テスト用: localStorage に __failCampaign があれば、キャンペーンのキーへの書き込みを失敗させる
  await context.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === 'ginka.campaign.v1' && this.getItem('__failCampaign')) throw new DOMException('quota', 'QuotaExceededError'); return set.call(this, k, v); };
    if (location.pathname.endsWith('stage01.html')) { const u = new URL(location.href); u.searchParams.set('debug', '1'); history.replaceState(null, '', u); }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const store = () => page.evaluate(([a, b, c]) => ({ ep01: JSON.parse(localStorage.getItem(a) || 'null'), ep02raw: localStorage.getItem(b), campaign: JSON.parse(localStorage.getItem(c) || 'null')?.state ?? null }), [K1, K2, KC]);
  const battleReady = () => page.waitForFunction(() => window.s01Debug && !s01Debug.snapshot().busy);
  const cell = async (key) => { const p = await page.evaluate((k) => s01Debug.snapshot().map.find((t) => t.x + ',' + t.y === k).screen, key); await page.mouse.click(p.x, p.y); await battleReady(); };
  /** 開発用の比較ページでテスト用セーブを書き(第1話のキーだけ)、新実装で開く */
  const openSave = async (id, ep02) => {
    await page.goto(base + '/ep01-preview.html');
    await page.evaluate(([k2, v]) => { if (v) localStorage.setItem(k2, v); }, [K2, ep02 ?? null]);
    await page.click(`[data-save="${id}"][data-impl="new"]`);
  };
  /** ADV の場面が表示されるまで待つ */
  const advShown = () => page.waitForFunction(() => document.querySelector('#chapter-title')?.hidden === true && !!document.querySelector('.spatial-root'));
  try { await run({ page, store, battleReady, cell, openSave, advShown, context }); assert.deepEqual(errors, [], '実行時エラー'); }
  finally { await context.close(); }
}

try {
  // ---------- 1・2・6: 更新前のセーブから再開 → 勝利 → ADV へ ----------
  await session(async ({ page, store, battleReady, cell, openSave, advShown }) => {
    await openSave('last-blow', ep02Save); // 場面7・狼は W1 だけ・リリアの経験値40。第1話のキーだけがある状態
    await page.waitForURL(/stage01\.html\?story=ep01/); // ADV のページ(chapter01.html?resume=ep01)から戦闘のページへ移る
    await battleReady();
    let s = await store();
    assert.equal(s.campaign.chapters.ep01.battles[EP01].status, 'inProgress', '更新前のセーブが取り込まれている');
    assert.deepEqual(s.campaign.roster.lilia.exp, 0, '戦闘の途中の経験値は、まだロスターへ書かれていない');
    assert.equal(s.ep01.battle.units.find((u) => u.id === 'lilia').growth.exp, 40, '第1話のセーブはそのまま');

    // 戦闘の途中で読み込み直しても、同じ盤面
    const before = await page.evaluate(() => s01Debug.snapshot().units.map((u) => ({ id: u.id, x: u.x, y: u.y, hp: u.hp })));
    await page.reload(); await battleReady();
    assert.deepEqual(await page.evaluate(() => s01Debug.snapshot().units.map((u) => ({ id: u.id, x: u.x, y: u.y, hp: u.hp }))), before);

    // リリアで最後の狼を攻撃 → 勝利 → 自動で ADV(場面5)へ戻る
    await page.click('[data-unit=lilia]'); await cell('4,7'); await page.click('#execute');
    await page.waitForURL(/chapter01\.html\?resume=ep01/);
    await advShown();
    s = await store();
    const b = s.campaign.chapters.ep01.battles[EP01];
    assert.deepEqual([b.status, b.cleared, b.rewarded, b.wins, b.save], ['won', true, true, 1, null], '勝利が確定');
    assert.deepEqual([s.campaign.roster.lilia.level, s.campaign.roster.lilia.exp, s.campaign.roster.lilia.source], [1, 70, EP01], 'リリアの経験値 40 + 撃破 30 が確定');
    assert.deepEqual([s.campaign.roster.mina.status, s.campaign.roster.mina.exp], ['guest', 50]);
    assert.deepEqual([s.ep01.scene, s.ep01.eastFarmWolvesRepelled, s.ep01.battle, s.ep01.allies.length], [5, true, undefined, 2], '第1話のセーブも以前と同じ形で書かれている');
    assert.equal(s.campaign.flags.eastFarmWolvesRepelled, true);

    // ページを読み込み直しても場面5から。成長は二重に記録されない
    await page.goto(base + '/chapter01.html?resume=ep01'); await advShown();
    await page.goto(base + '/chapter01.html');
    assert.equal(await page.locator('#episode-resume').isHidden(), false, '題名画面に「続きから」が出る');
    const again = await store();
    assert.deepEqual([again.campaign.roster.lilia.exp, again.campaign.chapters.ep01.battles[EP01].wins, again.ep01.scene], [70, 1, 5]);
    assert.equal(again.ep02raw, ep02Save, '第2話のセーブは1文字も変わらない');
    assert.equal(again.campaign.chapters.ep02.adv.scene, 2, '第2話の進行もキャンペーン状態に入っている');
    done.push('更新前のセーブから再開 → 戦闘のページへ移動 → 勝利 → ADV へ戻る → 読み込み直し: OK(成長は1回だけ確定、第2話のセーブは変化なし)');
  });

  // ---------- 5: キャンペーンのキーへ書けなかった時の復旧 ----------
  await session(async ({ page, store, battleReady, cell, openSave, advShown }) => {
    await openSave('last-blow');
    await page.waitForURL(/stage01\.html\?story=ep01/); await battleReady();
    await page.evaluate(() => localStorage.setItem('__failCampaign', '1')); // ここから、キャンペーンのキーへ書けない
    await page.click('[data-unit=lilia]'); await cell('4,7'); await page.click('#execute');
    await page.waitForURL(/chapter01\.html\?resume=ep01/); await advShown();
    let s = await store();
    assert.equal(s.ep01.scene, 5, '第1話のセーブへは書けている');
    assert.equal(s.campaign.chapters.ep01.battles[EP01].rewarded, false, 'キャンペーンのキーは古いまま');
    await page.evaluate(() => localStorage.removeItem('__failCampaign')); // 書けるようになった
    await page.goto(base + '/chapter01.html?resume=ep01'); await advShown();
    s = await store();
    assert.deepEqual([s.campaign.chapters.ep01.battles[EP01].rewarded, s.campaign.chapters.ep01.battles[EP01].wins, s.campaign.roster.lilia.exp, s.ep01.scene], [true, 1, 70, 5], '次に開いた時に、第1話のセーブから取り戻す');
    done.push('キャンペーンのキーだけ書けなかった場合の復旧: OK');
  });

  // ---------- 3・4: クリア後の「はじめから」と、再プレイの確認 ----------
  await session(async ({ page, store, advShown }) => {
    await page.goto(base + '/ep01-preview.html');
    const completed = { scene: 12, line: 0, minaMet: true, minaTemporaryAlly: false, eastFarmWolvesRepelled: true, minaTrustEstablished: true, episode01Completed: true, collaborators: ['mina'], result: 'victory',
      allies: [{ id: 'lilia', name: 'リリア', team: 'ally', hp: 20, maxHp: 34, atk: 13, def: 4, res: 2, growth: { name: 'リリア', level: 2, exp: 20, speed: 0 } }, { id: 'mina', name: 'ミーナ', team: 'ally', hp: 26, maxHp: 26, atk: 11, def: 3, res: 2, growth: { name: 'ミーナ', level: 1, exp: 70, speed: 0 } }] };
    await page.evaluate(([k1, k2, a, b]) => { localStorage.setItem(k1, a); localStorage.setItem(k2, b); }, [K1, K2, JSON.stringify(completed), ep02Clear]);

    await page.goto(base + '/chapter01.html');
    assert.equal(await page.locator('#episode-clear').isHidden(), false, '「第1話 完」が出る');
    assert.equal(await page.locator('#episode-resume').isHidden(), true, '「続きから」は出ない');
    const base0 = (await store()).campaign;
    assert.deepEqual([base0.chapters.ep01.status, base0.chapters.ep02.status, base0.roster.lilia.level, base0.roster.mina.status, base0.replay], ['cleared', 'cleared', 2, 'away', null]);
    const regular = (c) => { const { replay, session, revision, playerName, ...rest } = c; return JSON.stringify(rest); }; // プレイヤー名は題名画面の入力欄の値で変わるので、比べない

    // 第2話を、以前の実装のままの画面で「はじめから」遊んでいる途中、という状態にする(第2話のキーだけが更新される)
    await page.evaluate(([k2, v]) => localStorage.setItem(k2, v), [K2, ep02Save]);
    await page.goto(base + '/chapter01.html');
    let s = await store();
    assert.equal(s.campaign.replay?.chapter, 'ep02', '第2話の再プレイとして取り込まれている');

    // 「はじめから」→ 確認が出る → 断る: 何も変わらない
    const dialogs = [];
    page.once('dialog', async (d) => { dialogs.push(d.message()); await d.dismiss(); });
    await page.click('#episode-begin');
    await page.waitForTimeout(800);
    assert.match(dialogs[0], /第2話の再プレイが途中です。[\s\S]*終了して、第1話をはじめから遊びますか/);
    assert.equal(await page.locator('#chapter-title').isHidden(), false, '題名画面のまま');
    s = await store();
    assert.deepEqual([s.campaign.replay?.chapter, s.ep01.episode01Completed, s.ep02raw], ['ep02', true, ep02Save], '断ると何も変わらない');
    assert.equal(regular(s.campaign), regular(base0));

    // 「はじめから」→ 了承する: 第2話の再プレイを終えて、第1話の再プレイが始まる
    page.once('dialog', async (d) => { dialogs.push(d.message()); await d.accept(); });
    await page.click('#episode-begin');
    await advShown();
    s = await store();
    assert.equal(dialogs.length, 2);
    assert.deepEqual([s.campaign.replay?.chapter, s.campaign.replay?.adv.scene, s.ep01.scene, s.ep01.episode01Completed], ['ep01', 1, 1, false], '第1話の再プレイが場面1から始まる');
    assert.equal(regular(s.campaign), regular(base0), '正規の記録(クリア・成長・フラグ)は変わらない');
    assert.deepEqual(JSON.parse(s.ep02raw), JSON.parse(ep02Clear), '第2話のセーブは、正規の記録(クリア済み)の内容へ戻る');

    // 題名画面へ戻ると「続きから」で再プレイを再開できる。もう一度「はじめから」を選んでも、同じ第1話なので確認は出ない
    await page.goto(base + '/chapter01.html');
    assert.equal(await page.locator('#episode-resume').isHidden(), false);
    let asked = false; page.once('dialog', async (d) => { asked = true; await d.dismiss(); });
    await page.click('#episode-begin'); await advShown();
    assert.equal(asked, false);
    s = await store();
    assert.equal(regular(s.campaign), regular(base0));
    done.push('クリア後の「はじめから」は再プレイ / 別の話の再プレイが途中なら確認(断る → 変化なし、了承 → 終えて開始): OK');
  });

  console.log(done.join('\n'));
} finally { await browser.close(); }
