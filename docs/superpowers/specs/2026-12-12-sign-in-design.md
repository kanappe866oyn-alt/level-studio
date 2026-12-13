# Googleでログイン（Web版・exe版）設計書

2026-12-12 / アカウント機能 4回のうち 1回目（ログイン → ステージの保存 → AIの中継 → マイページ）

## 1. 目的と理由

LEVEL STUDIO は公開アプリになった。卒業制作として「AIで作るエディタ」であり続けたいが、
今はAIを使うのに各自が Gemini のキーを入れる必要がある。持ち主（本人）は次の流れを決めた。

- Googleアカウントでログインできる
- マイページで自分の Gemini キーを1回だけ登録できる（サーバーに暗号化して保存、ブラウザへは返さない、サーバー経由で使う、削除ボタンあり）
- ステージをアカウントに保存できる（Cloudflare D1 / R2）
- キーを持たない人が持ち主のキーを1日N回使えるかは持ち主が後で決める（初期は切）

この4つは別々のチャットで作る。今回はその土台になる **ログインだけ** を作る。
本人の選択で **Web版とexe版の両方** を今回いっしょに作る。exe版は
**いつものブラウザでログインしてexeに戻る** やり方（下の 4-A）に決まっている。

## 2. 目標・作らないもの・失敗とみなすもの

目標
- Web版: 右上の「Googleでログイン」から Google のアカウント選択だけでログインでき、名前と丸いアイコンが出る。押すとログアウト。
- exe版: 同じボタンを押すと既定のブラウザが開き、そこでログインすると exe 側も名前とアイコンになる。ログアウトもできる。
- ログイン状態を覚えておく（Web 30日 / exe 90日、使うたびに延長はしない）。
- サーバー側に「今のリクエストは誰か」を返す共通の関数を用意し、次の回（保存・中継・マイページ）がそれを使えるようにする。

作らないもの（次の回以降）
- ステージ保存、キー登録、AIの中継、マイページ、アカウント削除ボタン
- Apple ログイン（有料の開発者登録が要る）、メール＋パスワード
- 番号入力でのexeログイン（4-B）や levelstudio:// リンク（4-C）

失敗とみなすもの（動いていても失敗）
- ログインしない人、サーバーが落ちている時、オフラインの exe で、今までできたことが一つでもできなくなる
- AIキーや作品がサーバーに送られる（今回はどちらも送らない）
- ログインの鍵（セッションの合言葉）が exe の画面側（レンダラー）や URL、ログに出る
- 広告・解析用の追跡を足す

## 3. 前提と制約

- Web は静的サイトとして Cloudflare Pages（https://level-studio.pages.dev）に置いてあり、公開リポジトリの main に push すると自動で作り直される。サーバー側の処理は今まで一つも無い。
- サーバー処理は同じ Pages プロジェクトの **Pages Functions**（リポジトリ直下の `functions/`）で足す。データは **D1**（バインド名 `DB`）。追加の有料サービスは使わない。
- 今の AI キーはブラウザの sessionStorage にだけあり、ブラウザから直接 Gemini を呼んでいる（`src/core/aiSettings.js`, `src/diorama/ai.js`）。今回は変えない。
- exe（`desktop/application.mjs`）は画面を `levelstudio://` から読み込み、`sandbox: true` / `contextIsolation: true`、preload は無い。CSP（`desktop/bundlePaths.mjs` の `CONTENT_POLICY`）は外部スクリプトを禁止しているので、exe の画面では Google のログインスクリプトは動かせないし、動かさない。
- 本人しかできない作業: Google Cloud でログイン用クライアントIDを作る、Cloudflare で D1 を作ってバインドする、`wrangler login` と本番 D1 へのテーブル作成。Claude は手順書を用意し、パスワードやコードには触れない。
- 公開（snapshot push・exe リリース）は毎回本人の OK を取ってから。exe の番号は全部の作業が終わってから 0.1.93 を作る。
- 公開リポジトリは1コミットの snapshot で、`thesis_*.txt` などの私的ファイルを除いて作る（記録: project-reviewer-handoff-2026-12-11-publish）。`functions/` と `migrations/` は公開してよい（秘密は入れない）。

## 4. やり方の候補（exe版）

本人が選んだのは A。

- **A. いつものブラウザ＋PCの中だけの受け口（採用）**: exe が 127.0.0.1 の空きポートで短時間だけ受け口を開き、既定ブラウザでログインページを開く。ログイン後、ブラウザがその受け口へ使い捨ての番号を渡し、exe がサーバーで鍵に交換する（RFC 8252 のループバック方式＋PKCE と同じ考え方）。入力が要らず、よくあるアプリと同じ手順。ウイルス対策ソフトがまれに確認を出すのが弱点。
- B. exe に出た短い番号をブラウザで打つ: 最も確実だが手間とわかりにくさがある。今回は作らない。
- C. levelstudio:// のリンクで exe を呼ぶ: exe は zip を開くだけでインストールしないため、Windows へのリンク登録が不安定。外した。

Web 側は Google Identity Services（GIS）の **Google 公式ボタン（`renderButton`）** で ID トークンを受け取り、サーバーで検証する（ページ遷移が無く、作品を作っている途中でも消えない）。
GIS は自前で描いたボタンから ID トークンのポップアップを開けないため、押し方を本人に聞いた。

- **2回押す（本人が選択）**: 右上の「ログイン」を押すと小さな窓が開き、その中で GIS を読み込んで Google 公式ボタンを出す。秘密の値が要らず、自前の安全まわりが最少。
- 1回で開く自作の窓（`response_type=id_token`＋nonce の自前ポップアップ）: 手間は最小だが自前のコードが増える。不採用。
- ページを開いた時点で公式ボタン: ログインしない人にも毎回 Google のスクリプトを読ませる。不採用。
- 認可コード方式: クライアントシークレットとサーバーでの交換が要る。不採用。

## 5. 決まった作り方

### 5.1 データ（D1）

`migrations/0001_auth.sql`

```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY,              -- crypto.randomUUID()
  google_sub TEXT NOT NULL UNIQUE,  -- Google の利用者番号（メールは変わりうるのでこちらで識別）
  email TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  picture TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,      -- Unix ミリ秒
  last_login_at INTEGER NOT NULL
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,      -- SHA-256(鍵) の16進。鍵そのものは保存しない
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('web','desktop')),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE TABLE desktop_codes (
  code_hash TEXT PRIMARY KEY,       -- SHA-256(使い捨て番号)
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge TEXT NOT NULL,          -- base64url(SHA-256(verifier))
  expires_at INTEGER NOT NULL,      -- 発行から5分
  used_at INTEGER
);
```

期限切れの行は、ログイン処理のついでに `DELETE ... WHERE expires_at < now` で消す（定期実行は使わない）。

### 5.2 サーバー（`functions/`）

共通（`functions/_lib/` など。`_` 始まりのフォルダはルートにならない）
- `verifyGoogleIdToken(token, clientId, fetchKeys)`: Google の公開鍵（`https://www.googleapis.com/oauth2/v3/certs`、Cache-Control に従って記憶）で RS256 署名を WebCrypto で検証。`aud == GOOGLE_CLIENT_ID`、`iss` が `accounts.google.com` か `https://accounts.google.com`、`exp` が未来（時計ずれ 60 秒まで許す）、`email_verified == true` を確かめる。外部ライブラリは入れない。
- `newToken()`: 32 バイト乱数の base64url。保存は SHA-256 の16進のみ。
- `getUser(context)`: Cookie `__Host-ls_session`（ch.78 で改名） または `Authorization: Bearer <鍵>` からセッションを引き、期限内なら `{ id, email, name, picture }`、無ければ `null`。次の回もこれを使う。
- 状態を変える Cookie 付き POST は `Origin` がサイト自身（本番と開発の localhost）と一致しない時 403。Bearer 付きはこの確認を省く（Cookie が付かないため）。

ルート（JSON を返す。エラーは `{ error: "<code>" }` と適切な状態番号）
- `POST /api/auth/google` `{ credential }` → ID トークン検証 → users を google_sub で作成／更新（email, name, picture, last_login_at）→ web セッション作成 → `Set-Cookie: __Host-ls_session=<鍵>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000` → `{ user }`。
- `GET /api/auth/me` → `{ user }` または 401 `{ error: "signed_out" }`。
- `POST /api/auth/logout` → そのセッション行を消す（Cookie なら Cookie も消す）→ `{ ok: true }`。
- `POST /api/auth/desktop/code` `{ challenge }`（web セッション必須）→ 使い捨て番号を作って desktop_codes に保存 → `{ code }`。challenge は base64url 43 文字のみ受け付ける。
- `POST /api/auth/desktop/token` `{ code, verifier }` → 番号が未使用・期限内・`base64url(SHA-256(verifier)) == challenge` を確かめ、使用済みにして desktop セッション（90日）を作る → `{ token, user }`。どれか違えば 400 `{ error: "invalid_code" }`（理由は区別しない）。

環境変数（Pages の設定）: `GOOGLE_CLIENT_ID`（秘密ではないが値はここで管理）。D1 バインド `DB`。それ以外の秘密は今回要らない。

ブラウザに Google のクライアントIDを渡す方法: `GET /api/auth/config` → `{ googleClientId }`（ビルド時の埋め込みにしない。開発と本番で別IDにできるように）。

### 5.3 Web の画面

- 右上のアカウント欄（新しい部品 `AccountButton`）: トップページのヘッダー（`src/LandingPage.jsx` の「エディタを開く」の左）と、エディタのヘッダーの右端に置く。
  - 未ログイン: 「ログイン」。押すと小さな窓（「Googleアカウントでログインすると、次の回から作品の保存やAIキーの登録が使えます」程度の一言＋プライバシーページへのリンク）が開き、その時に初めて `https://accounts.google.com/gsi/client` を読み込んで、窓の中に Google 公式ボタンを出す。ボタンを押すと Google のポップアップでアカウントを選ぶ。窓は Esc と外側クリックで閉じる。
  - ログイン中: 丸いアイコン＋名前（長い名前は省略）。押すと小さなメニューに「ログアウト」。
  - 確認中・サーバー無し: 欄ごと出さない（エラー表示もしない。今まで通り使える）。
- 起動時に `/api/auth/me` を1回だけ呼ぶ。失敗しても他の動作に影響させない。
- Google のアイコン画像（`picture`）はそのまま `<img referrerpolicy="no-referrer">` で出す。
- `/privacy` に短いプライバシーページ（何を保存するか: Google の番号・メール・名前・アイコン・日時。使い道: ログインのため。消したい時の連絡先）。Google の同意画面に URL が要るため（Claude の判断）。
- **問い合わせ先は LEVEL STUDIO 専用の新しいアドレス**（本人が選択。本人が作る）。プライバシーページと Google 同意画面のサポートメールの両方に使う。本人の個人 Gmail はどこにも出さない。アドレスが決まるまではページ内で一か所の定数（例 `CONTACT_EMAIL`）にして、仮の値のまま公開しない。
- 文言は日本語。既存の見た目（`editor-skin.css`, `landing.css`）に合わせる。

### 5.4 exe版

- **メイン側（`desktop/`）が全部やる。** 画面側には鍵を渡さない。
- 新しい preload（`desktop/preload.cjs`、sandbox のまま `contextBridge` と `ipcRenderer` だけ）で `window.levelStudioDesktop.auth = { me(), signIn(), signOut() }` を出す。画面の `AccountButton` はこれがあれば exe の流れ、無ければ Web の流れを使う。
- `signIn()` の流れ:
  1. `state`（乱数）と `verifier`（32 バイト乱数 base64url）を作り、`challenge = base64url(SHA-256(verifier))`。
  2. `http.createServer` を `127.0.0.1`、ポート 0（空き番号）で開く。受けるのは `GET /callback` だけ。5 分で自動で閉じる。
  3. `shell.openExternal('<サーバー>/desktop-login?port=<P>&state=<S>&challenge=<C>')`。
  4. ブラウザ側の `/desktop-login` ページ: 未ログインなら Google ボタンを出す（Web と同じ `/api/auth/google`）。ログイン済みになったら `POST /api/auth/desktop/code { challenge }` → `http://127.0.0.1:<P>/callback?code=<X>&state=<S>` へ移動。port は 1024〜65535 の整数のみ、移動先は 127.0.0.1 固定。表示は「LEVEL STUDIO デスクトップにログインします」と、どのアカウントで入るか。
  5. exe の受け口: `state` が一致しなければ拒否。一致すれば「ログインできました。LEVEL STUDIO に戻ってください。このタブは閉じてかまいません。」の HTML を返して受け口を閉じ、`POST /api/auth/desktop/token { code, verifier }` を `net.fetch` で呼ぶ。
  6. 受け取った鍵を `safeStorage.encryptString` で暗号化して `userData/account.bin` に保存し、exe のウィンドウを前に出す。画面側には `{ user }` だけ返す。
- `safeStorage.isEncryptionAvailable()` が false の時は保存せず、その起動中だけログインを覚える（画面に「このPCではログインを覚えておけません」と一言）。
- `me()`: 保存した鍵で `GET /api/auth/me`（Bearer）。401 ならファイルを消して未ログイン扱い。通信できない時は「確認できない」として欄を出さない（ファイルは消さない）。
- `signOut()`: `POST /api/auth/logout`（Bearer）→ 成否にかかわらずファイルを消す。
- アイコン画像: exe の CSP は外部画像を禁止している（`img-src 'self' data: blob:`）。**CSP は緩めず**、メイン側が `picture` を `net.fetch` で取り込み（`https://*.googleusercontent.com` のみ、画像の種類と 1MB 以下を確認）、`data:` URL にして画面へ渡す。取れない時は名前の頭文字の丸を出す（Claude の判断）。
- `/desktop-login` ページは開いた時点で GIS を読み込み、公式ボタンをすぐ出してよい（ログインのためだけのページなので）。
- サーバーの場所は既定 `https://level-studio.pages.dev`。開発用に環境変数 `LEVEL_STUDIO_SERVER` で `http://localhost:8788` などへ変えられる。
- 2回目の `signIn()` が来たら、前の受け口を閉じてからやり直す。ユーザーがブラウザで閉じてしまった時は 5 分で静かに終わる（画面のボタンは「ログインを待っています… やめる」にし、やめるで受け口を閉じる）。

### 5.5 確かめ方

- 単体テスト（`node --test`、既存の `tests/*.test.mjs` に並べる）: ID トークン検証（テスト内で作った RSA 鍵で署名、aud/iss/exp/email_verified の各失敗）、鍵のハッシュ、セッションの期限、desktop 番号の交換（正しい verifier / 違う verifier / 使用済み / 期限切れ）、Origin 確認。D1 は SQLite 互換のメモリ上の代わり（`node:sqlite` が使えればそれ）で試す。
- 手元での実動: `wrangler pages dev`（開発用に devDependency として wrangler を入れる）でローカル D1 と Functions を動かし、アプリ内ブラウザで Google ログイン→名前表示→再読み込みで維持→ログアウトを確かめる。Google へのログイン操作は本人がやる。
- exe: `LEVEL_STUDIO_SERVER=http://localhost:8788` で `electron .` を起動し、ブラウザが開く→ログイン→exe に名前が出る→exe を閉じて開き直しても維持→ログアウト、を確かめる。exe の zip 作成は最後に1回だけ。
- 既存のテスト一式・lint・build がそのまま通ること。ログインしない時の動作が変わらないこと。

### 5.6 本人にやってもらう手順（手順書を Claude が作る）

0. LEVEL STUDIO 専用の問い合わせ用メールアドレスを作る。
1. Google Cloud Console: プロジェクト作成 → OAuth 同意画面（外部、アプリ名 LEVEL STUDIO、サポートメール＝0 のアドレス、プライバシーページ URL、範囲は openid/email/profile のみ）→ OAuth クライアント ID（ウェブアプリ）を作り、承認済みの JavaScript 生成元に `https://level-studio.pages.dev` と `http://localhost:8788` を入れる。できたクライアント ID（秘密ではない）を Claude に伝える。
2. Cloudflare ダッシュボード: D1 データベース `level-studio` を作成 → Pages プロジェクトの設定で D1 バインド `DB` を本番とプレビューに追加 → 環境変数 `GOOGLE_CLIENT_ID` を設定。
3. 手元で `npx wrangler login`（ブラウザで本人が許可）→ `npx wrangler d1 migrations apply level-studio --remote`。
4. 公開（snapshot push と exe 0.1.93 のリリース）は本人の OK の後。

## 6. 作る人に任せること

- ファイルの細かい分け方、部品の名前、CSS の細部
- `wrangler pages dev` と Vite の開発サーバーをどうつなぐか（プロキシか、ビルド結果を配るか）
- Google 公開鍵の記憶のしかた（Cache API かメモリか）
- `/desktop-login` と `/privacy` を SPA の中の画面にするか、別の小さな HTML にするか（Cloudflare Pages で直接開いて表示できること）
- エラー時の細かい文言
