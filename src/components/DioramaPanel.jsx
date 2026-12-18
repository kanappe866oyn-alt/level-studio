// "One sentence -> whole stage" controls (bottom dock) and the result card shown over the 3D view.
import { CENTERPIECE_NAMES, SCENERY, ROOM_KINDS } from '../diorama/contents.js';
import React, { useState } from 'react';
import { THEMES } from '../diorama/themes.js';
import { UNDERWATER_WORLDS, UNDERWATER_SHAPES } from '../diorama/underwaterCatalog.js';
import { LAYOUTS } from '../diorama/layouts.js';

// examples shown only while the input is empty: the chosen mode's own, or one per mode (examples.js)
import { examplesFor } from '../diorama/examples.js';
import { noveltyLine } from '../diorama/novelty.js';
import { PROXY_STOP_KINDS } from '../core/aiRoute.js';
import { proxyReason } from '../core/aiUsageText.js';

const MODES = [['fps', 'FPS'], ['free', '自由'], ['athletic', 'アスレチック']];
const MOODS = { sunset: '夕暮れ', night: '夜', morning: '朝' };
// mode・type・world・time of day; the world is left out when the title already says it (a title is often the world's name)
// (2026-11-24, docs chapter 48) a world whose name does not fit the request (themeShown false) is left out
const resultLine = report => [report.modeLabel, report.layoutName, report.themeName && report.themeShown !== false && !String(report.title || '').includes(report.themeName) ? report.themeName : null,
  report.mood && MOODS[report.mood] ? MOODS[report.mood] : null].filter(Boolean).join('・');

// Switch the map type or the world and build again (same sentence, same seed, same AI reading). Part of the
// generator panel, shown once there is a result.
function RebuildRow({ report, onRebuild, busy }) {
  const [layout, setLayout] = useState(report.layout);
  const [themeId, setThemeId] = useState(report.themeId);
  const [shown, setShown] = useState(report);
  if (shown !== report) { setShown(report); setLayout(report.layout); setThemeId(report.themeId); }
  const changed = layout !== report.layout || themeId !== report.themeId;
  return (
    <div className="dr-rebuild" role="group" aria-label="型と世界観を変えて作り直す">
      <span className="dg-label">作り直す</span>
      <label>型<select className="sel dr-layout" value={layout} onChange={e => setLayout(e.target.value)} disabled={busy}>
        {Object.entries(report.underwater ? UNDERWATER_SHAPES : LAYOUTS[report.mode] || {}).map(([id, def]) => <option key={id} value={report.underwater ? `underwater_${id}` : id}>{def.name}</option>)}
      </select></label>
      <label>世界観<select className="sel dr-theme" value={themeId} onChange={e => setThemeId(e.target.value)} disabled={busy}>
        {Object.entries(report.underwater ? UNDERWATER_WORLDS : THEMES).map(([id, th]) => <option key={id} value={report.underwater ? `underwater_${id}` : id}>{th.name}</option>)}
      </select></label>
      <button type="button" className="tbtn primary dr-rebuild-go" disabled={busy || !changed} onClick={() => onRebuild({ layout, themeId })}>{busy ? '作り直し中…' : 'この型・世界観で作り直す'}</button>
    </div>
  );
}

// The panel asks for the sentence and, if the person wants, the mode. Map type and world are read from the
// sentence (by the AI when a key is set, by the local reading otherwise) and can be switched after the result.
// Once a stage is made the panel folds to one line so the 3D view gets the room.
export function DioramaGenerator({ onGenerate, busy, status, canReadAI, aiSummary, onOpenAISettings, report, checks = report?.checks, lastText = '', onRebuild, aiFailed = null, shelfLine = '', shelfUse = null, onShelfUse = null, printCount = 0, onClearPrints = null }) {
  const [text, setText] = useState('');
  // no mode chosen = read from the sentence; pressing the chosen mode again clears it
  const [mode, setMode] = useState(null);
  // the result the person opened the panel again for (a new result folds it again)
  const resultKey = report ? `${report.seed}|${report.layout}|${report.themeId}|${report.title}` : null;
  const [openFor, setOpenFor] = useState(null);
  const collapsed = !!resultKey && openFor !== resultKey;
  const sentence = text.trim() || lastText.trim();
  const run = (variation = false, retryAI = false) => { if (!busy && sentence) onGenerate({ text: sentence, mode: mode || 'auto', variation, useAI: canReadAI, ...(retryAI ? { retryAI } : {}) }); };
  // (2026-11-24, docs chapter 48) after the AI failed, a press stays with the local reading (no AI call); asking the AI
  // again is its own button
  const variationButton = report && <>
    <button type="button" className="btn b-gray dg-variation" disabled={busy || !sentence} onClick={() => run(true)} title={aiFailed && !PROXY_STOP_KINDS.includes(aiFailed) ? '同じ文章のまま、手元の読み取りで配置と色を変えて作り直します（AIは呼びません）' : '同じ文章のまま、配置と色を変えてステージ全体を作り直します'}>別の配置で作る</button>
    {aiFailed && canReadAI && <button type="button" className="btn b-gray dg-retry-ai" disabled={busy || !sentence} onClick={() => run(true, true)} title="AIにもう一度、文章の読み取りを頼みます（AIを1〜2回呼びます。混み合っている時は別のモデルにも送るので2回です。それでも混み合っていると手元の読み取りになります）">AIでもう一度読む</button>}
  </>;

  // folded: only a short state (the full message stays in the tooltip)
  const shortState = busy ? { text: '生成中…' } : {
    text: checks ? `検査 ${checks.filter(c => c.ok).length}/${checks.length}` : '',
    warn: /失敗|できません|できなかった/.test(status || '') || (checks && checks.some(c => !c.ok)),
  };
  if (collapsed) {
    return (
      <section className="diorama-generator collapsed" aria-label="ステージの生成">
        <div className="dg-row">
          <span className="dg-current" title={report.title}><strong>{report.title}</strong><small>{resultLine(report)}</small></span>
          <div className={`generation-status dg-short ${shortState.warn ? 'warn' : ''}`} role="status" aria-live="polite" title={status || undefined}>{shortState.text}</div>
          <div className="dg-fold-actions">
            {variationButton}
            <button type="button" className="tbtn dg-open" onClick={() => { if (!text.trim() && lastText) setText(lastText); setOpenFor(resultKey); }} aria-expanded="false">✎ 入力を開く</button>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="diorama-generator" aria-label="ステージの生成">
      <div className="dg-row dg-top">
        <strong className="dg-title">一文から作る</strong>
        <div className="dg-modes" role="group" aria-label="モード（選ばないときは文章から決めます）" title="モードは選ばなければ文章から決めます。選んだボタンをもう一度押すと解除します。">
          {MODES.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={mode === id} className={`dg-chip ${mode === id ? 'on' : ''}`} onClick={() => setMode(m => (m === id ? null : id))}
              title={mode === id ? 'もう一度押すと解除して、文章から決めます' : `${label.replace(/^\S+\s/, '')}モードで作ります`}>{label}</button>
          ))}
        </div>
        <span className={`dg-ai ${canReadAI ? '' : 'off'}`}>
          <span className="ai-settings-summary" role="status">{aiSummary}</span>
          <button type="button" className="tbtn dg-key" onClick={onOpenAISettings}>AI設定</button>
          {report && <button type="button" className="tbtn dg-fold" onClick={() => setOpenFor(null)} aria-expanded="true">たたむ</button>}
        </span>
      </div>
      <div className="dg-row dg-main">
        <textarea className="inp grow dg-input" value={text} rows={2} maxLength={1000} onChange={e => setText(e.target.value)}
          placeholder="作りたいステージを一文で（例: 夜の港町で、灯台を目印に一周できる街）"
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run(false); } }} aria-label="作りたいステージ" />
        <div className="dg-actions">
          <button type="button" className="btn b-blue dg-go" disabled={busy || !sentence} onClick={() => run(false)}>{busy ? '生成中…' : '生成'}</button>
          {variationButton}
        </div>
      </div>
      {/* (2026-12-09, docs chapter 67) the shelf's own models for the things of their label (only the look changes) */}
      {shelfLine && shelfUse && onShelfUse && <div className="dg-shelf" role="group" aria-label="棚の自分のモデル">
        <label title="棚の札つきのモデルを、生成したステージのその種類の物の見た目に使います（当たり判定は元のまま）"><input type="checkbox" checked={shelfUse.on} disabled={busy} onChange={e => onShelfUse({ ...shelfUse, on: e.target.checked })} /> 📦 棚の自分のモデルを使う</label>
        <span>（{shelfLine}）</span>
        {shelfUse.on && <label>使う数<select className="sel" value={shelfUse.share} disabled={busy} onChange={e => onShelfUse({ ...shelfUse, share: e.target.value })} aria-label="棚のモデルを使う数">
          <option value="all">その種類の物を全部</option>
          <option value="some">半分くらい（元の物と混ぜる）</option>
        </select></label>}
      </div>}
      {/* (2026-12-09, docs chapter 70) the prints of the stages made before: a build like one of them is made another way */}
      {onClearPrints && <div className="dg-shelf dg-memory" role="group" aria-label="前に作ったステージの記録">
        <span title="作るたびに、骨組み・部屋のつながり・遊びの流れ・建物の並び・色を数字にした小さな記録（指紋）だけを、このブラウザ／アプリの中に残します。ステージや文章そのものは残さず、どこにも送りません。前と似たステージになった時は、別の組み方で作り直します。">🔁 前に作ったステージと比べて、似ていたら変える（記録 {printCount}件）</span>
        <button type="button" className="tbtn" disabled={busy || !printCount} onClick={onClearPrints} title="前に作ったステージの記録（指紋）を全部消します。次の生成は比べる相手がないので、今までと同じ作り方になります。">記録を消す</button>
      </div>}
      {!text.trim() && <div className="dg-examples" aria-label="例文">
        <span className="dg-label">例</span>
        {examplesFor(mode).map(example => (
          <button key={example} type="button" className="dg-example" onClick={() => setText(example)} title={example}>{example}</button>
        ))}
      </div>}
      {report?.joined?.stages && <div className="dg-row dg-joined" aria-label="つないだステージ">
        <span className="dg-label">つないだステージ</span>
        <span>{report.joined.stages.map((s, i) => `${i + 1}. ${s.title}（${s.layoutName}）`).join(' → ')}</span>
      </div>}
      {report && onRebuild && report.layout !== 'joined' && <RebuildRow report={report} onRebuild={onRebuild} busy={busy} />}
      {status && <div className="generation-status" role="status" aria-live="polite">{status}</div>}
    </section>
  );
}

// 依頼の反映: what the request asked for beyond mode / world / type (requirements.js) and whether the built stage
// kept it (fidelity.js). Its line sits next to the automatic checks' line (one line for both keeps the card short);
// each opens its details below. Things that could not be kept say why in a few words.
const FIDELITY_MARKS = { met: ['ok', '✓'], partial: ['part', '△'], missed: ['ng', '×'], unknown: ['unk', '?'] };
const FIDELITY_WORDS = { met: '反映できた', partial: '一部だけ', missed: '反映できなかった', unknown: '確かめられない' };
// (2026-11-23) the local reading that found nothing says so (it may have missed what the AI would read)
const fidelityHeadline = f => (f.total ? `依頼の反映 ${f.total}件中${f.met}件` : f.localOnly ? '依頼の反映 読み取りなし' : '依頼の反映 指定なし');
// the type's numbers applied for the request (tuning.js), in words
const DIFFICULTY_WORDS = { easy: 'やさしい', hard: '難しい' };
function tuningWords(t) {
  const a = t?.applied || {};
  return [a.scale ? `島とコースの大きさ ×${a.scale}` : null, a.spread ? `広さ ×${a.spread}` : null,
    a.count && a.count < 99 ? `区間 ${a.count}` : null, DIFFICULTY_WORDS[a.difficulty] ? `仕掛け ${DIFFICULTY_WORDS[a.difficulty]}` : null,
    a.checkpointEvery ? (a.checkpointEvery >= 99 ? '休憩地点なし' : `休憩地点 ${a.checkpointEvery}区間ごと`) : null,
    ...(t?.limits || []).map(l => l.text)].filter(Boolean);
}
// what the request put in the stage (contents.js): the centre piece, scenery things and rooms, with how many fitted
const CENTRE_HOW = { type: '', added: '（空いた場所に）', replacedHouse: '（家1軒の代わりに）', noRoom: '（置ける場所がありません）' };
function contentsWords(c) {
  if (!c) return [];
  const out = [];
  for (const p of c.placed || []) {
    if (p.what === 'centerpiece') out.push(`主役 ${CENTERPIECE_NAMES[p.item] || p.item}${CENTRE_HOW[p.how] ?? ''}`);
    else if (p.how === 'already') out.push(`${SCENERY[p.item]?.label || p.item} もとからあり`);
    else out.push(`${SCENERY[p.item]?.label || p.item} ${p.placed}${p.placed < p.asked ? `/${p.asked}${p.placed ? '' : '（置ける場所がありません）'}` : ''}`);
  }
  if (c.rooms && !c.rooms.type) out.push('部屋の指定：この型には部屋がありません');
  else for (const r of c.rooms?.kinds || []) if (r.built !== null) out.push(`${r.name || ROOM_KINDS[r.kind]?.name || r.kind} ${r.built}${r.count && r.built < r.count ? `/${r.count}` : ''}`);
  return out;
}
function FidelityBody({ fidelity, edited, tuning, contents }) {
  const { items = [], total = 0, localOnly } = fidelity;
  const extra = [fidelity.partial ? `一部だけ ${fidelity.partial}件` : null, fidelity.missed ? `反映できなかった ${fidelity.missed}件` : null, fidelity.unknown ? `確かめられない ${fidelity.unknown}件` : null].filter(Boolean).join('・');
  const head = total ? `依頼から読み取った指定 ${total}件のうち、反映できたのは${fidelity.met}件${extra ? `（${extra}）` : ''}`
    : localOnly ? '依頼から読み取れた指定はありません' : '依頼に、型と世界観のほかの指定はありませんでした';
  return (
    <div className="dr-part dr-fidelity">
      <div className="dr-part-head">{head}{edited ? '。生成したときの判定です' : ''}</div>
      {tuningWords(tuning).length > 0 && <div className="dr-metrics">{tuningWords(tuning).map((w, i) => <span key={i}>{w}</span>)}</div>}
      {contentsWords(contents).length > 0 && <div className="dr-metrics">{contentsWords(contents).map((w, i) => <span key={i}>{w}</span>)}</div>}
      {items.length > 0 && <ul className="dr-checks">
        {items.map((it, i) => <li key={i} className={FIDELITY_MARKS[it.status]?.[0] || 'unk'}>
          <span aria-hidden="true">{FIDELITY_MARKS[it.status]?.[1] || '?'}</span>
          <div><strong>{it.quote || it.value}<em>{it.label}・{FIDELITY_WORDS[it.status]}</em></strong><small>{it.reason}</small></div>
        </li>)}
      </ul>}
      {fidelity.playTime && <div className="dr-metrics"><span>遊ぶ時間の目安 {fidelity.playTime.seconds < 60 ? '1分未満' : `約${Math.round(fidelity.playTime.seconds / 60)}分`}</span>{fidelity.playTime.parts.map((p, i) => <span key={i}>{p.label}</span>)}</div>}
      {localOnly && <div className="dr-repairs">{contentsWords(contents).length ? 'AIなしでは細かい指定を読み取れません（数字・大きさ・方角・上り下り・順番の言葉と、主役・景色の物・部屋の名前だけを読み取りました）' : 'AIなしでは細かい指定を読み取れません（数字・大きさ・方角・上り下り・順番の言葉だけを読み取りました）'}</div>}
    </div>
  );
}

// What was made: title, a short description and whether the automatic checks pass (the items fold away).
// Checks run again by themselves after every edit, so there is no re-check button. The tile map (中間表現) is for
// development only: window.levelStudioDev.showMap = true.
export function DioramaReportCard({ report, recheck, onOverview, onClose, edited, sight, sightStale, onSightlines, onProposeCover }) {
  const [showMap, setShowMap] = useState(false);
  // the story shows two lines (the card stays short so the stage gets the room); a click shows all of it
  const [storyOpen, setStoryOpen] = useState(false);
  // which status line is open below: the automatic checks or 依頼の反映 (both start folded)
  const [part, setPart] = useState(null);
  if (!report) return null;
  const checks = recheck?.checks || report.checks;
  const metrics = recheck?.metrics || report.metrics;
  const passed = checks.filter(c => c.ok).length;
  const devMap = typeof window !== 'undefined' && !!window.levelStudioDev?.showMap;
  const fidelity = report.fidelity && report.fidelity.source !== 'error' ? report.fidelity : null;
  const togglePart = p => setPart(v => (v === p ? null : p));
  return (
    <aside className="diorama-report" aria-label="できたステージ">
      <div className="dr-head">
        <div>
          <div className="dr-mode">{resultLine(report)}<span className={`dr-reading ${report.aiReading ? 'ai' : 'local'}`} title={report.aiReading ? 'AIが文章を読み取った設計図で作りました（「別の配置で作る」は同じ読み取りを使い、AIを呼びません）' : PROXY_STOP_KINDS.includes(report.aiFailed) ? `${proxyReason(report.aiFailed)}。手元の読み取り（言葉の一覧）で作りました` : report.aiFailed ? (report.aiFailed === 'busy' ? 'AIが混み合っていたので' : report.aiFailed === 'timeout' ? 'AIが答えなかったので' : 'AIの読み取りに失敗したので') + '、手元の読み取り（言葉の一覧）で作りました。「別の配置で作る」も手元のまま作ります' : 'AIを使わず、手元の読み取り（言葉の一覧）で作りました'}>読み取り：{report.aiReading ? 'AI' : report.aiFailed === 'busy' ? '手元（AIが混み合っていたため）' : report.aiFailed === 'timeout' ? '手元（AIが答えなかったため）' : report.aiFailed && !PROXY_STOP_KINDS.includes(report.aiFailed) ? '手元（AIが失敗したため）' : '手元'}</span>{Number.isFinite(report.seed) && <span className="dr-seed" title="このステージの seed（保存すると同じステージが作り直せます）">seed {report.seed}</span>}</div>
          <h3>{report.title}</h3>
        </div>
        <div className="dr-head-actions">
          <button type="button" className="tbtn" onClick={onOverview} title="ステージ全体が見える視点に戻します">全景</button>
          <button type="button" className="tbtn" onClick={onClose} title="カードを閉じます（左上の「できたステージ」で開けます）">閉じる</button>
        </div>
      </div>
      <p className={`dr-story ${storyOpen ? 'open' : ''}`} onClick={() => setStoryOpen(v => !v)} title={storyOpen ? 'クリックで短く表示' : 'クリックで全文を表示'}>{report.story}</p>
      {report.hint && <p className="dr-ai dr-hint">{report.hint}</p>}
      {report.flow && <p className={`dr-flow ${report.flow.line ? '' : 'none'}`} title={report.flow.missing?.length ? report.flow.missing.map(m => m.why).join(' / ') : '鍵・扉・スイッチ・橋は、テストプレイで取る・開く・出るが動きます'}>
        <strong>遊びの流れ</strong>{report.flow.line || 'このステージには置ける所がありませんでした'}{report.flow.line && report.flow.missing?.length ? `（${report.flow.missing.length}つは置けず）` : ''}
      </p>}
      {noveltyLine(report.novelty) && <p className="dr-ai dr-novel" title={`これまでに作った${report.novelty.checked}個のステージと比べ、似ていたので別の組み方（${report.novelty.tries}通り）から選び直しました。検査と依頼の反映は元の作り方と同じかそれ以上です。`}>{noveltyLine(report.novelty)}</p>}
      {report.offTopic && <p className="dr-ai">{report.aiReading ? 'ゲームのステージとしての手掛かりが読み取れなかったため、文章の雰囲気からモードと世界観を選びました。' : '手掛かりになる言葉がなかったため、文章から決まるモードと世界観で作りました。「対戦」「散策」「アスレチック」や場所の名前を入れると狙いに近づきます。'}</p>}
      <div className="dr-status" role="group" aria-label="検査と依頼の反映">
        <button type="button" className={`dr-score dr-tab ${passed === checks.length ? 'ok' : 'warn'}`} aria-expanded={part === 'checks'} onClick={() => togglePart('checks')}
          title={`${recheck ? '編集後の自動検査' : '自動検査'}：${passed}/${checks.length} 項目を満たしています（クリックで詳しく）`}>
          <span>{recheck ? '編集後の検査' : '自動検査'} {passed}/{checks.length}{edited && !recheck ? '（検査中…）' : ''}</span>
        </button>
        {fidelity && <button type="button" className={`dr-score dr-tab dr-fid-tab ${fidelity.total && fidelity.met === fidelity.total ? 'ok' : fidelity.total ? 'warn' : 'plain'}`}
          aria-expanded={part === 'fidelity'} onClick={() => togglePart('fidelity')} title="依頼から読み取った指定を、できたステージで守れたか（クリックで詳しく）">
          <span>{fidelityHeadline(fidelity)}</span>
        </button>}
      </div>
      {part === 'checks' && <div className="dr-part">
        <ul className="dr-checks">
          {checks.map(c => <li key={c.id} className={c.ok ? 'ok' : 'ng'}><span aria-hidden="true">{c.ok ? '✓' : '!'}</span><div><strong>{c.label}</strong><small>{c.detail}</small></div></li>)}
        </ul>
        <div className="dr-metrics">
          {metrics.routes !== undefined && <span>ルート {metrics.routes}</span>}
          {metrics.pathLength !== undefined && <span>主経路 {metrics.pathLength}m</span>}
          {metrics.linearity !== undefined && <span>直線性 {metrics.linearity}</span>}
          {metrics.jumps !== undefined && <span>ジャンプ {metrics.jumps}</span>}
          {metrics.levels !== undefined && <span>高さの段 {metrics.levels}</span>}
          {metrics.landmarkVisibility !== undefined && <span>目印の見通し {metrics.landmarkVisibility}%</span>}
          {metrics.walkableArea !== undefined && <span>歩ける面積 {metrics.walkableArea}㎡</span>}
        </div>
        {report.tactical?.sites && <div className="dr-metrics">{report.tactical.sites.filter(s => s !== 'H').map(s => { const m = metrics['site' + s]; return m ? <span key={s}>{s}サイト 攻{m.attack}m／防{m.defend}m・入口{m.entrances}</span> : null; })}</div>}
        {report.course?.modules && <div className="dr-metrics">{report.course.modules.map((m, i) => <span key={i}>{i + 1}. {m}</span>)}</div>}
        {report.autoCover && <div className="dr-repairs">射線の分析で、遠くから見通されて隠れる場所がない{report.autoCover.placed}か所に低い壁を置きました（部品「射線を切る壁1〜{report.autoCover.placed}」・検査はすべて維持）</div>}
        {report.redesigns > 0 && <div className="dr-repairs">検査を満たすまで配置を{report.redesigns}回作り直しました</div>}
        {report.repairs?.length > 0 && <div className="dr-repairs">自動補修：{report.repairs.join(' / ')}</div>}
        <div className="dr-foot">部品 {report.pieceCount} 個（{report.partCount} パーツ）・生成 {report.ms}ms・seed {report.seed}</div>
      </div>}
      {part === 'fidelity' && fidelity && <FidelityBody fidelity={fidelity} edited={!!recheck} tuning={report.tuning} contents={report.contents} />}
      {report.mode === 'fps' && <div className="dr-sight">
        <div className="dr-sight-head"><strong>射線と被弾範囲</strong>
          <button type="button" className={`tbtn ${sight ? 'on' : ''}`} onClick={onSightlines}>{sight && !sightStale ? '隠す' : sightStale ? '編集後を調べ直す' : '射線を調べる'}</button></div>
        {sight && <>
          <div className="dr-legend"><span className="lg g" />見通されにくい<span className="lg y" />中<span className="lg r" />多くの場所から見える<span className="lg o" />遮蔽が足りない</div>
          <div className="dr-metrics">
            <span>見通されやすい床 {sight.result.summary.exposedShare}%</span>
            <span>最長の射線 {sight.result.summary.longest}m</span>
            <span>30m以上の射線 {sight.result.summary.longLines}組</span>
            <span>遮蔽が足りない {sight.result.summary.gaps}か所</span>
          </div>
          <table className="dr-times"><tbody>
            {[...new Set(sight.result.times.map(t => t.to))].map(to => <tr key={to}><th>{to}</th>{sight.result.times.filter(t => t.to === to).map(t => <td key={t.from}>{t.from} {t.seconds === null ? '—' : `${t.seconds}秒`}</td>)}</tr>)}
          </tbody></table>
          {sight.result.gaps.length > 0 && <button type="button" className="tbtn primary" onClick={onProposeCover} title="オレンジの地点に、見ている側をふさぐ低い壁を置きます。通れなくなる置き方はしません。">遮蔽物を置く（提案）</button>}
        </>}
      </div>}
      {devMap && <>
        <button type="button" className="tbtn dr-dev" onClick={() => setShowMap(v => !v)} aria-expanded={showMap}>中間表現（開発用）</button>
        {showMap && <pre className="dr-map" aria-label="タイルマップ（2m単位）">{report.map}</pre>}
      </>}
    </aside>
  );
}
