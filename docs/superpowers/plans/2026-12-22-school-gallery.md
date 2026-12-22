# 学内ギャラリー Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 同じ大学（`.ac.jp` の Microsoft アカウント）の人の作品を並べ、ワンクリックで歩け、同じ1文で作ってみて比べられる「学内ギャラリー」を Web 版と exe に足す。

**Architecture:** サーバーは Cloudflare Pages Functions + D1。新しい `functions/_lib/gallery.js` に学校の判定・公開・一覧・数の処理を集め、`functions/api/gallery/**` は1行の入口。写しは保存（ch.78）と同じ「ブラウザが gzip → base64 文字列 → 1MB chunk」。ページ側は `src/core/galleryCloud.js`（Web は fetch、exe は main プロセス経由の `window.levelStudioDesktop.gallery`）と `src/gallery/GalleryPage.jsx`。歩くのは既存エディタを「遊ぶだけ」で開いてすぐ `setIsPlaying(true)`。

**Tech Stack:** React 19 + three.js（@react-three/fiber）、Vite、Cloudflare Pages Functions、D1、Electron、node:test。

**Spec:** `docs/superpowers/specs/2026-12-22-school-gallery-design.md`

## Global Constraints

- 入れる人: `users.google_sub` が `microsoft:<tid>:<sub>`、`tid !== '9188040d-6c67-4c5b-b112-36a304b66dad'`、`users.email` が `.ac.jp` で終わる（大文字小文字無視）。学校 = `tid`。それ以外は `403 { error: 'not_school' }`。
- 学校はサーバーがセッションから出す。ブラウザから学校を受け取らない（管理者の `?school=` だけ例外）。
- ニックネーム 1〜20 文字、制御文字・改行なし。作者として本名・メール・学籍番号を出さない。
- 1人の公開は 10 作品まで（`too_many`, 413）。1 作品の写しは gzip 20MB まで（保存と同じ `LIMITS.bytes`）。1つの保存作品から公開は1件（`UNIQUE(user_id, stage_id)`）。公開し直しで `walks`・`tries` は残す。
- 絵: 480×270 JPEG 品質 0.8、サーバーは base64 を戻した大きさで 150KB 超を `too_big`（413）。
- 1文: 最大 200 文字。まとまりの印 `sentence_key` = NFKC＋前後の空白を削った文の SHA-256（16進）。「この1文で作ってみる」から作って公開した作品は元の `sentence_key` を使い、`from_item` に元の id。
- 一覧は新しい順 24 件ずつ。一覧 JSON に絵を入れない。絵は `GET /api/gallery/:id/thumb`（`image/jpeg`, `Cache-Control: private, max-age=86400`）。
- 数（歩いた・作ってみた・比べた）は同じ人・同じ対象・同じ UTC 日で1回。自分の作品の歩き・作ってみたは数えない。`gallery_daily` は 7 日より古い行を書き込みのついでに消す。
- 写しから除く: `logs` 全部、`metadata.design_rationale`、`metadata.nature_plan`、`aiReview`。
- 管理者: `wrangler.toml` の `GALLERY_ADMINS`（`users.id` のカンマ区切り、空なら誰も管理者でない）。
- Cookie の書き込み（POST/PUT/DELETE）は同じオリジンから（既存 `sameOrigin`）。
- 文言は短く、主観的・あいまいな言い方をしない。いらない情報は出さない。色はサイトの色（`src/landing.css` / `src/account.css` の変数）に合わせる。大学の色・ロゴは使わない。
- 秘密の値は書かない。公開リポジトリに個人の gmail を出さない。

## Review Focus

1. 公開し直し・取り下げのあとに一覧や比べる画面を開いた人 → 古い絵や消えた作品が残らない（絵の URL に `updated_at` を付けてキャッシュを外す）。Task 2 にテスト。
2. 「この1文で作ってみる」のあと1文を書き換えて作った → 元とつながない。Task 6 にテスト。
3. 写しを開いたら壊れていた／大きすぎた → 一覧に戻り「開けませんでした」と出る（エディタの作業中のものは消えない）。Task 6 にテスト。
4. ギャラリーで歩いている途中で Esc → ギャラリーの同じ位置に戻る（一覧を読み直さない）。Task 6 にテスト。
5. 学校の判定が `.AC.JP` の大文字や `foo.ac.jp.example.com` のような紛らわしいメールでも正しい → `.ac.jp` で**終わる**ものだけ。Task 1 にテスト。

---

### Task 1: 学校の判定・1文の印・ニックネームの決まり・テーブル

**Files:**
- Create: `migrations/0005_gallery.sql`（spec の「データ」の SQL そのまま）
- Create: `functions/_lib/gallery.js`
- Test: `tests/galleryRules.test.mjs`

**Interfaces:**
- Produces（`functions/_lib/gallery.js`）:
  - `PERSONAL_TENANT = '9188040d-6c67-4c5b-b112-36a304b66dad'`
  - `GALLERY_LIMITS = { perUser: 10, thumbBytes: 153600, sentence: 200, nickname: 20, page: 24 }`
  - `schoolOf({ sub, email }) -> string | null`（tid か null）
  - `normalizeSentence(text) -> string`、`async sentenceKey(text) -> string`（64 桁 16 進）
  - `checkNickname(raw) -> string | null`
  - `async schoolUser(context) -> { user: { id, email, name, sub }, school } | { response }`（`getUser` のあと `SELECT google_sub FROM users WHERE id = ?`。未ログイン 401 `signed_out`、学校でない 403 `not_school`）
  - `isAdmin(env, userId) -> boolean`

- [ ] **Step 1: テストを書く**（`tests/galleryRules.test.mjs`）
  - `schoolOf({ sub: 'microsoft:aaaa-tid:x', email: 'a@nagoya-bunri.ac.jp' }) === 'aaaa-tid'`
  - `schoolOf({ sub: 'microsoft:aaaa-tid:x', email: 'A@X.AC.JP' }) === 'aaaa-tid'`
  - `schoolOf({ sub: 'microsoft:aaaa-tid:x', email: 'a@foo.ac.jp.example.com' }) === null`
  - `schoolOf({ sub: \`microsoft:${PERSONAL_TENANT}:x\`, email: 'a@x.ac.jp' }) === null`
  - `schoolOf({ sub: 'microsoft:aaaa-tid:x', email: 'a@contoso.com' }) === null`
  - `schoolOf({ sub: 'google-123', email: 'a@x.ac.jp' }) === null`
  - `normalizeSentence('　ＡＢＣ の町 ') === 'ABC の町'`、`await sentenceKey('ＡＢＣ') === await sentenceKey(' ABC')`、長さ 64
  - `checkNickname('ゆき') === 'ゆき'`、`checkNickname('') === null`、21 文字 → null、`'a\nb'` → null、前後空白は削る
  - `isAdmin({ GALLERY_ADMINS: 'u1, u2' }, 'u2') === true`、`isAdmin({}, 'u1') === false`、`isAdmin({ GALLERY_ADMINS: '' }, '') === false`
  - D1 スタブ（`tests/helpers/d1Stub.mjs`）に 0005 が入り、`gallery_items` などが作れること（`createD1()` のあとに `INSERT` が通る）

- [ ] **Step 2: 失敗を確かめる** — `node --test tests/galleryRules.test.mjs` → `Cannot find module …/gallery.js`
- [ ] **Step 3: 実装** — `migrations/0005_gallery.sql` と `functions/_lib/gallery.js`。`schoolOf` は `/^microsoft:([^:]+):/` と `/\.ac\.jp$/i`。`sentenceKey` は `crypto.subtle.digest('SHA-256', …)`（`functions/_lib/crypto.js` の `sha256Hex` があれば使う）。
- [ ] **Step 4: 通ることを確かめる** — 同じコマンド → PASS。`tests/helpers/d1Stub.mjs` がマイグレーションを番号順に全部読むことも確かめる。
- [ ] **Step 5: Commit** — `feat(gallery): 学校の判定と1文の印、ギャラリーのテーブル`

### Task 2: 公開・一覧・写し・絵・取り下げ・ニックネーム（サーバー）

**Files:**
- Modify: `functions/_lib/gallery.js`
- Create: `functions/api/gallery/index.js`（GET 一覧 / POST 公開）、`functions/api/gallery/[id].js`（GET 写し / DELETE）、`functions/api/gallery/[id]/thumb.js`、`functions/api/gallery/profile.js`（GET/PUT）
- Test: `tests/galleryRoutes.test.mjs`

**Interfaces:**
- Consumes: Task 1 の全部。`functions/_lib/stages.js` の `LIMITS`, `checkTitle`（`stages.js` から `readBody` と chunk の切り方を export して共有する）。
- Produces（HTTP、すべて JSON は `{ error }` で失敗）:
  - `POST /api/gallery` — 本文は写しの base64 gzip（`readBody` と同じ検査）。ヘッダー: `X-Gallery-Stage`（保存作品 id、本人のものか確かめる）、`X-Gallery-Title`（encodeURIComponent, `checkTitle`）、`X-Gallery-Sentence`（encodeURIComponent, 1〜200 文字）、`X-Gallery-From`（任意、同じ学校の item id）、`X-Gallery-Thumb`（不可: 大きいので）→ 絵は JSON でなく **2 回目の呼び出し** `PUT /api/gallery/:id/thumb`（本文 base64 JPEG、`/9j/` で始まる）。返り値 `{ item: { id, updatedAt } }`。ニックネームが無ければ `409 { error: 'no_nickname' }`。
  - `GET /api/gallery?cursor=<created_at>&sentence=<key>` → `{ school: { label }, items: [{ id, title, sentence, sentenceKey, nickname, walks, sameCount, mine, createdAt, updatedAt }], next: <cursor|null> }`。`label` は同じ学校の `users.email` のドメインで一番多いもの。`sameCount` は同じ `sentence_key` の自分以外の件数。
  - `GET /api/gallery/:id` → 写しの base64（`handleRead` と同じヘッダー形、`X-Gallery-Sentence` 付き）。他校 404。
  - `GET /api/gallery/:id/thumb` → `image/jpeg`。他校 404。
  - `DELETE /api/gallery/:id` → 本人か管理者。それ以外 404。
  - `GET /api/gallery/profile` → `{ nickname | null }`、`PUT /api/gallery/profile` `{ nickname }` → `{ nickname }`。
  - 管理者: `GET /api/gallery?school=<tid>` 可、`DELETE /api/gallery/profile/<userId>` でニックネームを消す（その人の作品は「名前なし」と出る）。

- [ ] **Step 1: テストを書く**（`tests/galleryRoutes.test.mjs`、`tests/authRoutes.test.mjs` の作り方で D1 スタブとセッションを用意）
  - 学校 A の人が公開 → 学校 A の別の人の一覧に出る／学校 B の人には出ない／`GET /:id` も B は 404
  - Google の人・個人 Microsoft の人は全部の入口で 403 `not_school`
  - ニックネーム無しで公開 → 409 `no_nickname`
  - 他人の保存作品 id で公開 → 404
  - 11 作品目 → 413 `too_many`
  - 同じ保存作品で公開し直し → 行は1つ、`walks` は前の値のまま、`updatedAt` が新しい
  - 絵が 150KB 超 → 413、`/9j/` で始まらない → 400
  - 一覧の 25 件目以降は `next` で取れる、新しい順
  - `X-Gallery-From` 付き公開 → `sentenceKey` が元と同じ、元の `sameCount` が 1 増える
  - 手で同じ文（全角・前後空白違い）を公開 → 同じ `sentenceKey`
  - 取り下げ: 本人 OK、他人 404、管理者 OK（`GALLERY_ADMINS` に入れた user）
  - 管理者の `?school=` は効く、管理者でない人の `?school=` は無視して自分の学校
  - 一覧の JSON に `thumb` が無い。絵の URL にキャッシュ外しのため `updatedAt` が返る
- [ ] **Step 2: 失敗を確かめる** — `node --test tests/galleryRoutes.test.mjs`
- [ ] **Step 3: 実装** — `handleGalleryList`, `handleGalleryPublish`, `handleGalleryRead`, `handleGalleryThumbGet`, `handleGalleryThumbPut`, `handleGalleryDelete`, `handleProfileGet`, `handleProfilePut`, `handleProfileAdminDelete` を `gallery.js` に。入口ファイルは `functions/api/stages/*.js` と同じ1行形。
- [ ] **Step 4: 通ることを確かめる** — 同じコマンド、加えて `node --test tests/stageSaveRoutes*.test.mjs tests/authRoutes.test.mjs`（`stages.js` の export 追加で壊れていない）
- [ ] **Step 5: Commit** — `feat(gallery): 公開・一覧・写し・絵・取り下げ・ニックネームのサーバー`

### Task 3: 研究のための数（歩いた・作ってみた・比べた）と書き出し

**Files:**
- Modify: `functions/_lib/gallery.js`
- Create: `functions/api/gallery/[id]/walk.js`、`functions/api/gallery/[id]/try.js`、`functions/api/gallery/sentence/[key]/compare.js`
- Create: `tools/gallery_stats.mjs`
- Test: `tests/galleryCounts.test.mjs`

**Interfaces:**
- Produces: `POST …/walk` / `…/try` → `{ counted: boolean, walks|tries }`、`POST /api/gallery/sentence/:key/compare` → `{ counted }`。`async countOnce(db, { target, kind, userId, day }) -> boolean`（`INSERT OR IGNORE` の changes で判定、ついでに `DELETE FROM gallery_daily WHERE day < ?`（7 日前））。
- `node tools/gallery_stats.mjs [--local] [--out output/gallery-stats-YYYY-MM-DD.csv]` → 列 `school_label,sentence,items,walks,tries,published_from_tries,compare_opens`。`wrangler d1 execute level-studio --remote|--local --json --command …` を `child_process` で呼ぶ。ニックネーム・メール・user id を出さない。

- [ ] **Step 1: テストを書く**
  - 同じ人が同じ作品を同じ日に 3 回歩く → `walks` 1、翌日（`now` を進める）→ 2
  - 自分の作品を歩く／作ってみる → `counted: false`、数は増えない
  - 比べる: 同じ人同じ日 2 回 → `compare_opens` 1
  - 他校の作品・他校の印 → 404
  - 8 日前の `gallery_daily` 行が、次の書き込みで消える
  - `tools/gallery_stats.mjs` の行を作る関数 `statsRows(itemsRows, sentencesRows)`（export）に固定データを入れ、CSV の列と値、ニックネームが含まれないこと
- [ ] **Step 2: 失敗を確かめる** — `node --test tests/galleryCounts.test.mjs`
- [ ] **Step 3: 実装**
- [ ] **Step 4: 通ることを確かめる**
- [ ] **Step 5: Commit** — `feat(gallery): 歩いた・作ってみた・比べた数と書き出し`

### Task 4: ページ側の通信（Web と exe）と写しの作り方

**Files:**
- Create: `src/core/galleryCloud.js`
- Create: `desktop/galleryFlow.mjs`
- Modify: `desktop/preload.cjs`（`gallery: { list, open, thumb, publish, remove, profile, setProfile, count }`）、`desktop/application.mjs`（`createGalleryFlow` を `createStageFlow` と同じ形で登録、IPC 名 `gallery:*`）
- Test: `tests/galleryCloud.test.mjs`、`tests/desktopGalleryFlow.test.mjs`

**Interfaces:**
- Produces（`src/core/galleryCloud.js`）:
  - `publishableProject(project) -> project`（Global Constraints の「写しから除く」を除いた新しいオブジェクト。元を変えない）
  - `createGalleryCloud({ fetchImpl, desktop, timeoutMs, longMs })` → `{ isDesktop, list({ cursor, sentenceKey, school }), open(id) -> { ok, project, title, sentence }, thumbUrl(item) -> string（Web は '/api/gallery/<id>/thumb?v=<updatedAt>'、exe は main から data URL を得る `thumb(id)`）, publish({ stageId, title, sentence, fromItem, project, thumbDataUrl }) -> { ok, item }, remove(id), profile(), setProfile(nickname), count(kind, target) }`。失敗は `{ ok: false, code }`（`stageCloud.js` と同じ流儀、投げない）。
  - `GALLERY_MESSAGES`（code → 短い文。`not_school`: 「大学のアカウント（Microsoft）でログインすると、同じ大学の作品が見られます。」、`no_nickname`, `too_many`: 「公開できるのは10作品までです。」, `too_big`, `not_found`: 「この作品は公開をやめたか、消されました。」, その他は「うまくいきませんでした。もう一度試してください。」）
  - `thumbFromCanvasDataUrl(dataUrl, { width: 480, height: 270, quality: 0.8 }) -> Promise<string>`（OffscreenCanvas/Canvas で縮めて `data:image/jpeg;base64,…`）

- [ ] **Step 1: テストを書く**
  - `publishableProject` が `logs`, `metadata.design_rationale`, `metadata.nature_plan`, `aiReview` を持たず、`objects` と残りの `metadata` はそのまま、元のオブジェクトは変わらない
  - Web: `publish` が `POST /api/gallery`（ヘッダー 3 つ、本文が `H4sI` 始まり）→ `PUT /api/gallery/<id>/thumb` の順に呼ぶ（fetch のスタブで記録）。1 回目が失敗したら 2 回目を呼ばない
  - Web: `list` が 403 を `{ ok:false, code:'not_school' }` に、`open` が壊れた本文を `bad_stage` に
  - `thumbUrl` に `v=<updatedAt>` が付く
  - exe: `desktopGalleryFlow` が Bearer を付けて同じ URL を呼び、トークンが無ければ `signed_out`（`tests/desktopStageFlow.test.mjs` の作りをまねる）
- [ ] **Step 2: 失敗を確かめる** — `node --test tests/galleryCloud.test.mjs tests/desktopGalleryFlow.test.mjs`
- [ ] **Step 3: 実装**（gzip/base64 は `stageCloud.js` の `toBase64`/`fromBase64` と pack/unpack を export して使う）
- [ ] **Step 4: 通ることを確かめる** — 加えて `node --test tests/stageCloud.test.mjs tests/desktopStageFlow.test.mjs tests/desktopAccountWiring.test.mjs`
- [ ] **Step 5: Commit** — `feat(gallery): ページ側の通信（Web・exe）と写しの作り方`

### Task 5: ギャラリーの画面（一覧・同じ1文・ニックネーム）と入口

**Files:**
- Create: `src/gallery/GalleryPage.jsx`、`src/gallery/gallery.css`、`src/gallery/galleryText.js`（画面の文言をまとめる）
- Modify: `src/AppLauncher.jsx`（`#gallery` で開く。`#guide` と同じ作り）、`src/LandingPage.jsx`（ナビに「ギャラリー」）、`src/components/TopToolbar.jsx`（「その他の操作」に「学内ギャラリー」）、`src/App.jsx`（`showGallery` を `showGuide` と同じ形で）、`src/components/CloudStages.jsx`（公開中の印と「公開をやめる」）
- Test: `tests/galleryPage.test.mjs`

**Interfaces:**
- Consumes: Task 4 の `createGalleryCloud`, `GALLERY_MESSAGES`。
- Produces: `<GalleryPage cloud backLabel onBack onWalk(item) onTry(item) initialSentenceKey />`。`onWalk` / `onTry` は Task 6 が受け取る。一覧の状態（読み込んだ件数・スクロール位置・開いている「同じ1文」）は `GalleryPage` の外（`useGalleryState()` を `galleryText.js` と同じフォルダの `galleryState.js` に）に持ち、Esc で戻ったとき読み直さない。

画面（spec の図のとおり）:
- 見出し「学内ギャラリー」＋学校の `label`、右に「戻る」。
- カード: 絵（ボタン、押すと `onWalk`）、1文（2行で切る）、ニックネーム、`👣 N`、`sameCount > 0` なら「同じ1文 N件」（押すと同じ1文の画面、`count('compare', key)`）、「…」に「この1文で作ってみる」（`onTry`）、自分の作品なら「公開をやめる」、管理者なら「管理者として消す」。
- 同じ1文の画面: 上に1文、下にカード。「すべて」に戻るボタン。
- 管理者（一覧の返り値に `admin: true` を足す）には、見出しの横に学校を選ぶ欄（`GET /api/gallery/schools` → `[{ school, label, items }]`、管理者だけ。Task 2 に入口とテストを足す）。
- `not_school` のときは一覧の代わりに `GALLERY_MESSAGES.not_school` だけ。
- 作品が 0 件: 「まだ作品がありません。エディタの『その他の操作』から公開できます。」
- 下まで行ったら `next` で次を読む（IntersectionObserver）。

- [ ] **Step 1: テストを書く**（`tests/guide.test.mjs` / `tests/cloudStagesUi.test.mjs` と同じく、React を `react-dom/server` で描いて文字と構造を確かめる）
  - `not_school` の文だけが出る
  - カードに 1文・ニックネーム・歩いた数・「同じ1文 2件」が出て、メールや本名の欄が無い
  - 0 件の文
  - `galleryText.js` の文言に「棚」など使わない語が無い（既存の文言テストの決まりに合わせる）
  - `#gallery` で `AppLauncher` がギャラリーを開く（`launchFromUrl` / hash 処理の関数を export してテスト）
- [ ] **Step 2: 失敗を確かめる** — `node --test tests/galleryPage.test.mjs`
- [ ] **Step 3: 実装**
- [ ] **Step 4: 通ることを確かめる** — 加えて `node --test tests/guide.test.mjs tests/cloudStagesUi.test.mjs` と `npx eslint .`
- [ ] **Step 5: Commit** — `feat(gallery): ギャラリーの画面と入口`

### Task 6: ワンクリックで歩く・この1文で作ってみる・エディタから公開

**Files:**
- Modify: `src/AppLauncher.jsx`（`launch.gallery = { item, project }` で `Editor` を開く）、`src/App.jsx`（`initialGallery` を受けて「遊ぶだけ」: 左右の欄と上の操作を隠し、読み込み後 `setIsPlaying(true)`。Esc / 遊び終わりで `onGalleryBack()`。隅に「Esc でギャラリーへ」「この1文で作ってみる」「エディタで開く」）、`src/App.jsx` の「その他の操作」に「学内に公開」（いま開いている保存作品を公開する流れ）
- Create: `src/gallery/PublishDialog.jsx`（ニックネームの小窓 → 確認の小窓 → 撮る → 送る）、`src/gallery/playOnly.js`（遊ぶだけの状態の決まり）
- Test: `tests/galleryPlay.test.mjs`

**Interfaces:**
- Consumes: Task 4 `createGalleryCloud`, `publishableProject`, `thumbFromCanvasDataUrl`；Task 5 `GalleryPage` の `onWalk` / `onTry`、`useGalleryState`；既存 `StageCaptureBridge` の `captureRef`、`cloudLink`（いま開いている保存作品）、`inputText` / `logs.promptHistory[0]`、`defaultTitle`。
- Produces（`src/gallery/playOnly.js`）:
  - `tryOrigin(item) -> { itemId, sentenceKey, sentence }`（エディタが覚える「元の作品」）
  - `originForPublish(origin, currentSentence) -> string | null`（`normalizeSentence` が一致するときだけ `origin.itemId`、違えば null）
  - `publishSentence({ inputText, promptHistory, title }) -> { sentence, hasSentence }`（1文が無ければ題名を使い `hasSentence: false`）

流れ:
- `onWalk(item)`: `cloud.open(item.id)` → 成功なら遊ぶだけで開いてすぐ歩く、`count('walk', id)`。失敗（`bad_stage` / `too_big` / `network`）なら一覧に `GALLERY_MESSAGES` を出して戻る。エディタの作業中のもの（自動保存）は触らない: 遊ぶだけの状態は自動保存をしない。
- 「エディタで開く」: 写しを**保存されていない新しい作品**として通常のエディタで開く（`cloudLink` は無し）。
- `onTry(item)`: `count('try', id)`、通常のエディタを開いて入力欄に1文を入れて作る（いつもの作る処理、seed は新しく）、`tryOrigin(item)` を覚える。
- 「学内に公開」: 保存していない変更があれば「先に保存してください」。ニックネームが無ければ小窓。確認「この作品を、同じ大学の人が見られるようにします。ニックネーム『◯◯』で出ます。」→ 「全景」に視点をそろえて `captureRef` → `thumbFromCanvasDataUrl` → `publish({ stageId: cloudLink.stageId, title, sentence, fromItem: originForPublish(origin, sentence), project: publishableProject(buildProjectFile()), thumbDataUrl })`。

- [ ] **Step 1: テストを書く**
  - `originForPublish({ itemId:'g1', sentence:'雪の町' }, '　雪の町 ') === 'g1'`、`'雪の村'` なら null、origin が null なら null
  - `publishSentence({ inputText:'', promptHistory:[], title:'手で組んだ' })` → `{ sentence:'手で組んだ', hasSentence:false }`
  - 遊ぶだけの状態の決まり関数 `playOnlyFlags(initialGallery)` → `{ hideChrome: true, autosave: false, startPlaying: true }`、無いときは全部 false
  - 写しを開けなかったときの結果を一覧の通知文に変える `walkFailureMessage(code)` が `GALLERY_MESSAGES` の文を返す
  - Esc で戻ったとき `useGalleryState` の件数・スクロール位置が残る（状態オブジェクトの関数をテスト）
- [ ] **Step 2: 失敗を確かめる** — `node --test tests/galleryPlay.test.mjs`
- [ ] **Step 3: 実装**
- [ ] **Step 4: 通ることを確かめる** — 加えて `npx eslint .`、`npm run build`
- [ ] **Step 5: 手元で確かめる** — `wrangler d1 migrations apply level-studio --local`、`GALLERY_ADMINS` を一時的に入れた `wrangler pages dev --port 8788`（`.dev.vars` は本人のもの、中身は見ない）。D1 の local に、学校のアカウントのテスト用ユーザーとセッションを SQL で入れて（実在しない `@test.ac.jp`）、Browser pane で: 公開 → 一覧 → 絵を押して歩く → Esc で同じ位置に戻る → この1文で作ってみる → 保存 → 公開 → 「同じ1文 1件」→ 比べる画面 → 取り下げ。画面写真を撮る。
- [ ] **Step 6: Commit** — `feat(gallery): ワンクリックで歩く・この1文で作ってみる・エディタから公開`

### Task 7: プライバシー・設定・記録

**Files:**
- Modify: `public/privacy.html`（spec の「プライバシー」4 項目、日付を更新）、`tests/privacyText.test.mjs`
- Modify: `wrangler.toml`（`GALLERY_ADMINS = ""` とコメント「管理者の users.id。秘密ではない」）、`tools/check_sign_in_ready.mjs`（`GALLERY_ADMINS` が user id の形でないものを含んだら問題として出す）、`tests/signInReady.test.mjs`
- Modify: `docs/diorama-engine-2026-11-12.md`（「## 93. 学内ギャラリー（2026-12-22）」）
- Modify: `src/guide/guideData.js` は今回触らない（使い方ページの写真撮り直しは別。spec の範囲外）

- [ ] **Step 1: テストを書く** — privacy に「学内に公開」「ニックネーム」「7日」が入る／`GALLERY_ADMINS = "not an id"` で check が問題を出す
- [ ] **Step 2: 失敗を確かめる**
- [ ] **Step 3: 実装**
- [ ] **Step 4: 全部確かめる** — `npx eslint .`、`node tools/check_sign_in_ready.mjs` → `sign-in settings ok`、全テスト `npm test`（約1時間、裏で）。worktree に無い `output/` や `training_source_projects/` を読むテストの ENOENT は関係ない失敗として記録する。
- [ ] **Step 5: Commit** — `docs(gallery): プライバシー・設定・記録`

公開（master への取り込み・push・exe 0.1.105）は本人の OK をもらってから。公開後、本人に大学のアカウントで公開→一覧→歩く、を試してもらう。管理者の `users.id` は公開後に本人の行を D1 で確かめて `GALLERY_ADMINS` に入れる。
