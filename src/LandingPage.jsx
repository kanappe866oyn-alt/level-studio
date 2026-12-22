import React, { useEffect, useRef } from 'react';
import './landing.css';
import { formatDraftTime, draftTitle } from './core/draftStorage.js';
import { isDesktopApp } from './core/runtimePlatform.js';
import { AI_CALLS_PER_DAY } from './core/aiUsageText.js';
import AccountButton from './components/AccountButton.jsx';
import CloudStages from './components/CloudStages.jsx';
import { desktopDownload } from './core/desktopDistribution.js';
import GuideTeaser from './guide/GuideTeaser.jsx';

// (2026-12-08, docs chapter 64) The top page in the logo's colours (black, the white solid, the cyan-to-violet glow).
// One orchestrated opening (the logo builds up, the headline rises, the stage lands), then motion only where it shows
// how the tool works: a sentence is typed and its stage is drawn in lines, then filled with colour as the page scrolls.
// Every picture is a real stage built by the editor (tools/landing_pictures.mjs). prefers-reduced-motion shows the end states.

const img = name => `${import.meta.env.BASE_URL}images/landing/${name}`;
const brand = name => `${import.meta.env.BASE_URL}brand/${name}`;

// pictures of the checked maps on the page, by catalog id
const STARTER_PICTURES = {
  'fps-threelane-canyon_dam-101': 'stage-dam.webp',
  'free-canal-canal_city-701': 'stage-canal.webp',
  'athletic-factory-toy_factory-501': 'stage-toy.webp',
  'fps-bomb2-desert_bazaar-202': 'stage-bazaar.webp',
  'free-lake-japanese_town-732': 'stage-temple.webp',
  'athletic-tower-volcano_forge-651': 'stage-volcano.webp',
};
const MODE_NAMES = { combat: 'FPS', free: '自由', platforming: 'アスレチック' };

const modes = [
  ['fps', 'FPS', 'stage-dam.webp', '撃ち合うための遮蔽と見通し。「射線を調べる」で、見通されやすい場所を色分けできます。', '峡谷の水門施設'],
  ['free', '自由', 'stage-canal.webp', '歩いて巡るための町や庭。広場・市場・高台を道と橋でつなぎ、一周できるかを確かめます。', '空中運河の交易都市'],
  ['jump', 'アスレチック', 'stage-toy.webp', 'バネ・歯車・開閉する足場を跳んで進むコース。落ちたら直前のチェックポイントから。', '空に浮かぶおもちゃ工場'],
];

const more = [
  ['選んだ所だけ、1文で作り直す', 'クリックした建物や地面に「この建物を学校に」「ここに森を足して」と1文。ほかの場所と、それまでの編集はそのままです。'],
  ['部品を選んで直す', '動かす・回す・複製・消す。部品1つだけを別の形や色に作り直すことも。どの操作のあとも自動で検査し直します。'],
  ['自分のモデルを置く', '手持ちの3Dモデル（.glb）をステージに置いたり、部品の見た目にしたりできます。'],
  ['歩いて確かめて、GLBで書き出す', 'スタート地点から一人称で歩けます。仕上げたステージは、ほかの3DツールへGLBで渡せます。'],
];

const creditGroups = [
  { title: 'モデル', sites: [
    ['Quaternius', 'https://quaternius.com/index.html'],
    ['Kenney', 'https://kenney.nl/assets'],
    ['Sketchfab', 'https://sketchfab.com/feed', 'CC0の素材のみ使用'],
    ['Open Source 3D Assets', 'https://www.opensource3dassets.com/ja'],
    ['The Base Mesh', 'https://www.thebasemesh.com/'],
  ] },
  { title: 'マテリアル', sites: [
    ['ambientCG', 'https://ambientcg.com/'],
    ['CGBookcase', 'https://www.cgbookcase.com/'],
  ] },
  { title: 'モデル・マテリアル', sites: [
    ['Poly Haven', 'https://polyhaven.com/'],
  ] },
  { title: '書体', sites: [
    ['Unbounded（SIL OFL 1.1）', 'https://github.com/googlefonts/unbounded'],
  ] },
];

const SENTENCE = '運河の町を、橋で一周できるように歩きたい';
const STEPS = ['文章を読む（モード・世界観・広さ）', '設計図を作る', '地形・道・建物・仕掛けを置く', '歩いて行けるか・一周できるかを検査'];

// Scroll- and pointer-linked values are written as CSS variables on the page; nothing re-renders while scrolling.
function useStageMotion(pageRef) {
  useEffect(() => {
    const page = pageRef.current;
    if (!page) return undefined;
    // small screens show the sentence scene as still (no sticky stage there), like reduced motion
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce), (max-width: 900px)').matches;
    const build = page.querySelector('.lp-build'), say = page.querySelector('.lp-say-text'), steps = [...page.querySelectorAll('.lp-steps li')];
    let frame = 0;
    const update = () => {
      frame = 0;
      const h = page.clientHeight || 1;
      page.style.setProperty('--hero', Math.min(1, page.scrollTop / h).toFixed(3));
      if (!build) return;
      const r = build.getBoundingClientRect(), top = page.getBoundingClientRect().top;
      const p = Math.min(1, Math.max(0, (top - r.top) / Math.max(1, r.height - h)));
      const typed = Math.min(1, p / 0.25), drawn = Math.min(1, Math.max(0, (p - 0.12) / 0.3)), fill = Math.min(1, Math.max(0, (p - 0.42) / 0.45));
      build.style.setProperty('--drawn', drawn.toFixed(3));
      build.style.setProperty('--fill', fill.toFixed(3));
      if (say) say.textContent = SENTENCE.slice(0, Math.round(SENTENCE.length * typed));
      const reached = [typed > 0.05, drawn > 0.4, fill > 0.05, fill >= 1];
      steps.forEach((li, i) => li.classList.toggle('on', reached[i]));
      build.classList.toggle('done', fill >= 1);
    };
    if (reduce) {
      if (say) say.textContent = SENTENCE;
      build?.style.setProperty('--drawn', '1'); build?.style.setProperty('--fill', '1');
      steps.forEach(li => li.classList.add('on')); build?.classList.add('done');
      return undefined;
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    const hero = page.querySelector('.lp-hero');
    const onPointer = event => {
      const b = hero.getBoundingClientRect();
      page.style.setProperty('--tilt-x', (((event.clientX - b.left) / b.width - 0.5) * 14).toFixed(2));
      page.style.setProperty('--tilt-y', (((event.clientY - b.top) / b.height - 0.5) * -9).toFixed(2));
    };
    update();
    page.addEventListener('scroll', onScroll, { passive: true });
    hero?.addEventListener('pointermove', onPointer);
    window.addEventListener('resize', onScroll);
    return () => { page.removeEventListener('scroll', onScroll); hero?.removeEventListener('pointermove', onPointer); window.removeEventListener('resize', onScroll); if (frame) cancelAnimationFrame(frame); };
  }, [pageRef]);
}

// (docs chapter 64, round 2) The mode cards lean toward the pointer (their floor glow, stage picture and small play
// motion sit at different depths). Cards, rows and samples are assembled once as they come into view (landing.css);
// a mode card then plays its small motion once. Large screens with motion only.
function useModeMotion(pageRef) {
  useEffect(() => {
    const page = pageRef.current;
    const list = page?.querySelector('.lp-modes');
    if (!list || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const cards = [...list.querySelectorAll('.lp-mode')];
    const rest = card => { card.classList.remove('hot'); card.style.removeProperty('--rx'); card.style.removeProperty('--ry'); };
    const onMove = event => {
      const card = event.target.closest?.('.lp-mode');
      cards.forEach(c => { if (c !== card) rest(c); });
      if (!card || event.pointerType === 'touch') return;
      const b = card.getBoundingClientRect();
      card.classList.add('hot');
      card.style.setProperty('--rx', (((event.clientX - b.left) / b.width - 0.5) * 16).toFixed(2));
      card.style.setProperty('--ry', (((event.clientY - b.top) / b.height - 0.5) * -12).toFixed(2));
    };
    const onLeave = () => cards.forEach(rest);
    list.addEventListener('pointermove', onMove);
    list.addEventListener('pointerleave', onLeave);
    const timers = [];
    let seen = null;
    if (window.matchMedia('(min-width: 901px)').matches && 'IntersectionObserver' in window) {
      seen = new IntersectionObserver(entries => entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        // the lists are watched, not the cards: a piece that starts moved away may have its box off screen
        seen.unobserve(entry.target);
        for (const el of entry.target.children) {
          el.classList.add('in');
          if (el.classList.contains('lp-mode')) { el.classList.add('play'); timers.push(setTimeout(() => el.classList.remove('play'), 4200)); }
        }
      }), { root: page, threshold: 0.25 });
      page.querySelectorAll('.lp-modes, .lp-rows, .lp-starters').forEach(el => seen.observe(el));
      page.classList.add('lp-ready');
    }
    return () => { list.removeEventListener('pointermove', onMove); list.removeEventListener('pointerleave', onLeave); seen?.disconnect(); timers.forEach(clearTimeout); };
  }, [pageRef]);
}

// the small play motion on each mode's picture: a sight that aims, a camera that circles, a ball that hops platforms
function ModeFx({ kind }) {
  if (kind === 'fps') return <span className="lp-fx lp-fx-fps" aria-hidden="true"><i /></span>;
  if (kind === 'free') return <span className="lp-fx lp-fx-free" aria-hidden="true"><i /></span>;
  return <span className="lp-fx lp-fx-jump" aria-hidden="true"><b /><b /><b /><i /></span>;
}

function PlayMark() { return <span className="lp-play" aria-hidden="true" />; }

// (2026-12-13, ch.78) account / onAccountChange / accountRefreshKey come from App; cloudStages is the stage client and
// onOpenCloudStage(stage) opens one in the editor. The saved-stages section shows only for a signed-in account.
export default function LandingPage({ scenes, onLaunch, onSelectScene, drafts = [], storageWarning = '', onRestoreDraft, hasCurrentWork = false,
  account = null, onAccountChange, accountRefreshKey = 0, cloudStages = null, onOpenCloudStage, onRenamedCloudStage, onDeletedCloudStage, onSignedOut, onAIKeyChange, onOpenGuide, onOpenGallery, gallery = null, onNew = null, shares = null }) {
  const desktop = isDesktopApp();
  const download = desktopDownload({ url: import.meta.env.VITE_DESKTOP_DOWNLOAD_URL || '', hostname: globalThis.location?.hostname || '' });
  const page = useRef(null);
  useStageMotion(page);
  useModeMotion(page);
  const launchLabel = hasCurrentWork ? '現在の作業に戻る' : desktop ? 'アプリで制作をはじめる' : 'ブラウザで試す';
  // (2026-12-22) with a work open the big button goes back to it, so the other two start a new one (the open work is kept
  // in 保存した作業を再開 first, by App); without one they open the editor as before
  const fresh = hasCurrentWork && onNew;
  const openButton = <button type="button" className="lp-button lp-button-small" onClick={fresh ? onNew : onLaunch}><PlayMark />{fresh ? '新しく作る' : 'エディタを開く'}</button>;
  return (
    <div className="lp" lang="ja" ref={page}>
      <a className="lp-skip" href="#lp-main">本文へ移動</a>
      <header className="lp-header">
        <div className="lp-wrap lp-header-row">
          <a className="lp-brand" href="#lp-main"><img src={brand('logo-mark-128.webp')} alt="" width="36" height="36" /><span>LEVEL STUDIO</span></a>
          <nav aria-label="トップページ">
            <a href="#lp-build">1文から作る</a><a href="#lp-modes">できること</a><a href="#guide" onClick={event => { event.preventDefault(); onOpenGuide?.(); }}>使い方</a><a href="#lp-starters">サンプル</a>{onOpenGallery && <a href="#gallery" data-gallery-opener="" onClick={event => { event.preventDefault(); onOpenGallery(); }}>ギャラリー</a>}{!desktop && <a href="#lp-desktop">Windowsアプリ</a>}
          </nav>
          <AccountButton variant="landing" onAccountChange={onAccountChange} refreshKey={accountRefreshKey} onAIKeyChange={onAIKeyChange} />
          {openButton}
        </div>
      </header>
      <main id="lp-main" tabIndex={-1}>
        {(storageWarning || drafts.length > 0) && <div className="lp-wrap lp-recovery-zone">
          {storageWarning && <p className="lp-recovery-warning" role="status">{storageWarning}</p>}
          {drafts.length > 0 && <section className="lp-recovery" aria-labelledby="lp-recovery-title">
            <div><h2 id="lp-recovery-title">保存した作業を再開</h2><p>{desktop ? 'このアプリに保存した最近の作業です。最大5件まで残ります。' : 'このブラウザに保存した最近の作業です。最大5件まで残ります。'}</p></div>
            <div className="lp-recovery-list">{drafts.map(draft => <button type="button" key={draft.id} onClick={() => onRestoreDraft(draft)}>
              <strong>{draftTitle(draft)}</strong>
              <span>{formatDraftTime(draft.savedAt)}・{draft.project.objects.length}個のオブジェクト</span>
              <span className="lp-recovery-go">この作業を再開</span>
            </button>)}</div>
          </section>}
        </div>}
        <div className="lp-wrap">{account?.status === 'signed_in' && cloudStages && <CloudStages cloud={cloudStages} onOpen={onOpenCloudStage} onRenamed={onRenamedCloudStage} onDeleted={onDeletedCloudStage} onSignedOut={onSignedOut} gallery={gallery} shares={shares} variant="landing" className="lp-cloud" labelledBy="lp-cloud-title">
          <h2 id="lp-cloud-title">アカウントに保存した作品</h2>
          <p>エディタ右上のアカウントから「サーバーに保存」した作品です。別の端末やアプリ版からも開けます。</p>
        </CloudStages>}</div>

        <section className="lp-hero lp-wrap" aria-labelledby="lp-title">
          <div className="lp-hero-copy">
            <h1 id="lp-title"><span className="lp-line"><span>1文で、</span></span><span className="lp-line"><span>歩けるステージ。</span></span></h1>
            <p className="lp-lead">書いた1文から、地形・道・建物・仕掛けまで入ったジオラマを組み立てます。町や島をまるごと、建物の中まで。できたら、その場で歩いて確かめられます。</p>
            <div className="lp-actions">
              <button type="button" className="lp-button" onClick={onLaunch}><PlayMark />{launchLabel}</button>
              <a className="lp-button lp-button-ghost" href="#lp-starters">サンプルを見る</a>
            </div>
            <p className="lp-note">APIキーなしで、生成・編集・テストプレイ・保存まで使えます。ログインすれば、AIにも文章を読ませられます（1日{AI_CALLS_PER_DAY}回まで）。</p>
          </div>
          <div className="lp-scene" aria-hidden="true">
            <div className="lp-glow" />
            <div className="lp-rig">
              <div className="lp-logo3d">{Array.from({ length: 10 }, (_, i) => <img key={i} src={brand('logo-mark-512.webp')} alt="" style={{ '--i': i }} />)}</div>
              <img className="lp-hero-stage" src={img('stage-canal.webp')} alt="" width="910" height="796" fetchPriority="high" />
            </div>
          </div>
        </section>

        <section id="lp-build" className="lp-build" aria-labelledby="lp-build-title">
          <div className="lp-wrap lp-build-inner">
            <div>
              <h2 id="lp-build-title" className="lp-sr-only">1文から、ステージができるまで</h2>
              <p className="lp-say" aria-hidden="true">「<span className="lp-say-text" />」<span className="lp-caret" /></p>
              <p className="lp-sr-only">例：「{SENTENCE}」と書くと、次の順にステージができます。</p>
              <ol className="lp-steps">{STEPS.map(s => <li key={s}><i aria-hidden="true" />{s}</li>)}</ol>
              <p className="lp-build-result">空中運河の交易都市<span className="lp-build-check">自動検査 4/4</span></p>
            </div>
            <div className="lp-sheet">
              <img className="lp-sheet-lines" src={img('stage-canal-lines.webp')} alt="" loading="lazy" width="910" height="796" />
              <img className="lp-sheet-color" src={img('stage-canal.webp')} alt="1文から組み立てた、運河と時計塔のある空中の町" loading="lazy" width="910" height="796" />
              <span className="lp-sheet-edge" aria-hidden="true" />
            </div>
          </div>
        </section>

        {/* (2026-12-20) the flow in five scenes on real editor pictures; the how-to page explains every control */}
        {onOpenGuide && <section id="lp-tour" className="lp-section lp-wrap" aria-labelledby="lp-tour-title">
          <h2 id="lp-tour-title">書いて、直して、歩く。</h2>
          <p className="lp-section-intro">エディタでの流れです。ボタンの1つずつは「使い方」で。</p>
          <GuideTeaser onOpenGuide={onOpenGuide} />
        </section>}

        <section id="lp-modes" className="lp-section lp-wrap" aria-labelledby="lp-modes-title">
          <h2 id="lp-modes-title">3つの遊び方から。</h2>
          <p className="lp-section-intro">モードは選ばなければ、文章から決まります。</p>
          <div className="lp-modes">{modes.map(([kind, name, file, text, title], n) => <figure className={`lp-mode lp-mode-${kind}`} key={kind} style={{ '--n': n }}>
            <div className="lp-mode-art"><div className="lp-mode-tilt"><span className="lp-mode-floor" aria-hidden="true" /><img src={img(file)} alt={`${name}モードのステージ「${title}」`} loading="lazy" /><ModeFx kind={kind} /></div></div>
            <figcaption><h3>{name}</h3><p>{text}</p></figcaption>
          </figure>)}</div>
        </section>

        <section className="lp-section lp-wrap lp-wide" aria-labelledby="lp-town-title">
          <div className="lp-wide-art"><img src={img('stage-island.webp')} alt="港と砂浜と灯台のある小さな島を、1文からまるごと組み立てたステージ" loading="lazy" width="1400" height="733" /></div>
          <div className="lp-wide-copy"><h2 id="lp-town-title">町や島を、まるごと。</h2><p>「港と砂浜と灯台の岬と裏山がある小さな島をまるごと」。文章に出た駅・神社・学校などの建物は全部入れて、町全体を組み立てます。大きな町は10秒ほどかかります。</p></div>
        </section>
        <section className="lp-section lp-wrap lp-wide lp-wide-flip" aria-labelledby="lp-inside-title">
          <div className="lp-wide-art lp-wide-photo"><img src={img('inside-school.webp')} alt="学校の1階を、屋根と上の階を外して上から見たところ" loading="lazy" width="1400" height="789" /></div>
          <div className="lp-wide-copy"><h2 id="lp-inside-title">建物の中まで、歩ける。</h2><p>外から見た建物に間取りがあり、教室や廊下を歩けます。2階以上へは階段で。編集中は「見る階」で屋根と上の階を外して、部屋を上から確かめられます。</p></div>
        </section>

        <section className="lp-section lp-wrap" aria-labelledby="lp-more-title">
          <h2 id="lp-more-title">できたあとも、1文と手で。</h2>
          <div className="lp-rows">{more.map(([title, text], n) => <div className="lp-row" key={title} style={{ '--n': n }}><span className="lp-hex" aria-hidden="true" /><h3>{title}</h3><p>{text}</p></div>)}</div>
        </section>

        <section id="lp-starters" className="lp-section lp-wrap" aria-labelledby="lp-starters-title">
          <h2 id="lp-starters-title">サンプルから始める。</h2>
          <p className="lp-section-intro">選ぶと、検査済みのステージがすぐ開きます。APIキーは要りません。</p>
          <div className="lp-starters">{scenes.map((scene, index) => <button className="lp-starter" type="button" key={`${scene.title}-${index}`} style={{ '--n': index % 3 }} onClick={() => onSelectScene(scene)}>
            <span className="lp-starter-art">{STARTER_PICTURES[scene.entry?.id] ? <img src={img(STARTER_PICTURES[scene.entry.id])} alt="" loading="lazy" /> : <span className="lp-hex lp-hex-big" />}</span>
            <span className="lp-tag">{MODE_NAMES[scene.mode] || scene.theme}</span>
            <strong>{scene.title}</strong>
            <span className="lp-starter-text">{scene.description}</span>
            <span className="lp-starter-go"><PlayMark />開く</span>
          </button>)}</div>
        </section>

        <section id="lp-desktop" className="lp-section lp-wrap lp-download" aria-labelledby="lp-desktop-title">
          <h2 id="lp-desktop-title">まず試すならブラウザ。<br />じっくり作るならWindowsアプリ。</h2>
          <p className="lp-section-intro">生成・編集の機能は同じです。作品はJSONファイルで持ち運べます。ログインすれば、アカウントに保存して別の端末やアプリ版でも開けます。アプリは開発サーバーを起動せずに使えて、ネットがなくても生成から保存までできます（AIで読む時だけ接続が要ります）。</p>
          <div className="lp-comparison-wrap"><table className="lp-comparison"><caption>使い方に合わせて選ぶ</caption><thead><tr><th scope="col">できること</th><th scope="col">ブラウザ</th><th scope="col">Windowsアプリ</th></tr></thead><tbody>
            <tr><th scope="row">生成・編集・歩いて確認</th><td>対応</td><td>対応</td></tr>
            <tr><th scope="row">はじめ方</th><td>URLを開く</td><td>ZIPを展開して起動</td></tr>
            <tr><th scope="row">オフラインでの制作</th><td>ページやモデルの読み込みに接続が必要</td><td>生成から保存まで対応</td></tr>
            <tr><th scope="row">作業の自動保存</th><td>使っているブラウザ内</td><td>Windowsユーザーのアプリ内</td></tr>
            <tr><th scope="row">クラウドAI</th><td>接続・API設定が必要</td><td>接続・API設定が必要</td></tr>
          </tbody></table></div>
          <div className="lp-download-panel">
            <div><h3>{desktop ? 'Windowsアプリで制作できます。' : 'Windows版をダウンロード'}</h3><p>{download.platform}・試作版 {download.version}・ZIP形式</p></div>
            {desktop ? <button type="button" className="lp-button" onClick={onLaunch}><PlayMark />アプリで制作を続ける</button> : download.available
              ? <a className="lp-button" href={download.url} download={download.local ? download.fileName : undefined}>Windows版をダウンロード</a>
              : <p className="lp-download-status" role="status">配布ファイルの公開準備中です。ブラウザ版は今すぐ使えます。</p>}
            <ol><li>ZIPをダウンロードして「すべて展開」します。</li><li>展開したフォルダ内の「LevelStudio.exe」を開きます。青い画面が出たら「詳細情報」→「実行」で開けます。</li><li>周りのファイルも必要です。移動するときはフォルダごとコピーします。</li></ol>
            <p className="lp-note">Windows 64bit向けの試作版です。ブラウザとアプリの自動保存は同期しません。「保存」で残したJSONを「その他の操作」の「保存したファイルを開く」から読み込んで移動してください。ログインすれば、アカウントに保存して別の端末やアプリ版でも開けます。</p>
          </div>
        </section>

        <section className="lp-section lp-wrap lp-faq" aria-labelledby="lp-faq-title"><h2 id="lp-faq-title">はじめる前に。</h2>
          <details><summary>サンプルを使うのにAPIキーは必要ですか？</summary><p>必要ありません。1文からの生成も、APIキーがなければ手元の読み取りで作ります。編集・一人称で歩く・JSONやGLBでの保存もそのまま使えます。AIに文章を読ませたい時は、ログインしてください。</p></details>
          <details><summary>作業は自動保存されますか？</summary><p>{desktop ? 'このアプリ内に最近の作業を最大5件保存します。終了して開き直した後も「保存した作業を再開」から戻れます。ブラウザ版との保存領域は別です。作品の移動や長期保管には「保存」でJSONファイルを残してください。ログインすれば、アカウントに保存して別の端末やブラウザ版でも開けます。APIキー・参考画像・Undoの履歴は自動保存に含みません。' : 'このブラウザ内に最近の作業を最大5件保存します。再読み込み後はページ上部の「保存した作業を再開」から戻れます。タブやブラウザを閉じても残ります。同じブラウザ・同じURLで再開してください。サイトデータの削除やシークレットモードの終了時には消えます。別の端末への移動や長期保管には、エディタの「保存」でJSONファイルを残してください。ログインすれば、アカウントに保存して別の端末やアプリ版でも開けます。APIキー・参考画像・Undoの履歴は自動保存に含みません。'}</p></details>
          <details><summary>他の人の作品が表示されることはありますか？</summary><p>{desktop ? '作品は、このWindowsユーザーのアプリ内に保存されます。ブラウザ版や別の端末との自動同期はありません。同じWindowsユーザーを共有する場合は保存履歴も共有されます。' : '別のPCの作品は表示されません。作品は各自のブラウザに保存され、端末間の自動同期はありません。同じPC・同じブラウザの同じプロフィールを共有する場合は、保存履歴も共有されます。'}</p></details>
          <details><summary>操作方法はどこで確認できますか？</summary><p>{onOpenGuide ? <><button type="button" className="lp-inline-link" onClick={onOpenGuide}>使い方のページ</button>で、エディタのボタンを画面の写真つきで1つずつ説明しています。</> : '使い方のページで、エディタのボタンを画面の写真つきで1つずつ説明しています。'}エディタでは「その他の操作」の「操作ガイド」から開けます。PCとマウスでの操作をおすすめします。</p></details>
          <details><summary>AIを使うには何が必要ですか？</summary><p>ログインすれば、キーなしでGeminiを1日{AI_CALLS_PER_DAY}回まで使えます（アメリカ西海岸の0時に戻ります）。もっと使う時は、マイページで自分のGeminiのキーを登録してください。ローカルAIは、マイページの「AI設定」から使えます。</p></details>
          <details><summary>どのような3D空間を作れますか？</summary><p>FPS・自由・アスレチックの3つの遊び方で、地形・道・建物・仕掛けの入ったジオラマを作れます。町や島をまるごと、建物の中の部屋まで組み立てます。できたステージは、選んだ所だけ1文で作り直したり、部品を手で直したりして仕上げます。</p></details>
          <details><summary>作ったステージをBlenderやUnityで使えますか？</summary><p>使えます。エディタ右上の「GLB出力」で書き出します。動く部品の動きと、当たり判定の箱も入ります。</p>
            <ol className="lp-faq-steps">
              <li><b>Blender：</b>「ファイル」→「インポート」→「glTF 2.0」で開き、画面下の ▶ を押すと動きます。当たり判定は「当たり判定」の中の箱です。Shiftを押しながら目のマークを押すと、箱ごと隠れます。</li>
              <li><b>Unity：</b>「Window」→「Package Manager」を開き、左上の「＋」→「Add package by name…」に「com.unity.cloud.gltfast」と入れて「Add」を押します。GLBは「Assets」→「Import New Asset…」で読み込みます。読み込んだGLBを選び、Inspectorの「Animation」を「Legacy」にして「Apply」を押すと、置いて ▶ を押した時に動きます。</li>
              <li><b>Unityの当たり判定：</b>GLBを置き、「当たり判定」の中の箱をまとめて選びます。「Add Component」→「Box Collider」を足し、「Mesh Renderer」のチェックを外すと、見えない壁と床になります。</li>
            </ol>
            <p>動く部品の当たり判定は入りません。BlenderやUnityで付けてください。</p>
          </details>
        </section>

        <section className="lp-final lp-wrap"><img src={brand('logo-mark-128.webp')} alt="" width="72" height="72" loading="lazy" /><h2>次のステージは、1文から。</h2><button type="button" className="lp-button" onClick={fresh ? onNew : onLaunch}><PlayMark />{fresh ? '新しく作る' : 'エディタを開く'}</button></section>

        <section id="lp-credits" className="lp-section lp-wrap lp-credits" aria-labelledby="lp-credits-title">
          <h2 id="lp-credits-title">素材クレジット</h2>
          <p className="lp-section-intro">モデルやマテリアルの一部に、以下のサイトで公開されている素材を使用・参考にしています。すべてのモデルが外部素材ではなく、制作者自身が制作したモデルも含まれています。素材を公開してくださった皆さまに感謝します。</p>
          <div className="lp-credit-groups">{creditGroups.map(({ title, sites }) => (
            <div key={title}>
              <h3>{title}</h3>
              <ul>{sites.map(([name, url, note]) => (
                <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{name} <span aria-hidden="true">↗</span><span className="lp-sr-only">（新しいタブで開く）</span></a>{note && <small>{note}</small>}</li>
              ))}</ul>
            </div>
          ))}</div>
        </section>
      </main>
      <footer className="lp-footer lp-wrap"><span className="lp-footer-brand">LEVEL STUDIO</span><a href="#lp-credits">素材クレジット</a><a href="#lp-main">ページ上部へ</a></footer>
    </div>
  );
}
