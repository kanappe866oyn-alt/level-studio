# Stage Saving (ch.78) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Signed-in people save stages to their account (D1 only), then list / open / rename / delete them from the editor and the top page, on the web and in the exe.

**Architecture:** The page gzips the same JSON the 保存 button writes and sends the bytes; the server never parses it, only checks size/shape/limits, cuts it into 1,000,000-byte chunks in `stage_chunks`, and joins them on open. The web talks to `/api/stages*` with the cookie; the exe page goes through `window.levelStudioDesktop.stages`, and the main process adds the Bearer token.

**Tech Stack:** Cloudflare Pages Functions + D1, node:test with `tests/helpers/d1Stub.mjs`, React (Vite), Electron IPC, `CompressionStream` / `DecompressionStream`.

**Spec:** `docs/superpowers/specs/2026-12-13-stage-save-design.md`

## Global Constraints

- D1 only. No R2, nothing that can be billed.
- Limits: 30 stages per person; per person total ≤ 20 × 1024 × 1024 bytes (gzip); one stage ≤ the same 20 MB; site total ≤ 400 × 1024 × 1024 bytes → `server_full`. Title 1–60 characters (counted as code points, `[...title].length`), trimmed, no control characters (`/[\u0000-\u001f\u007f]/`).
- Chunk size 1,000,000 bytes (D1 row limit is 2,000,000).
- Error codes: `signed_out` 401, `not_found` 404, `bad_origin` 403, `too_many` 413, `too_big` 413, `server_full` 507, `bad_title` 400, `not_gzip` 400, `newer_on_server` 409.
- Every response `Cache-Control: no-store`. Another person's stage or a missing stage are both 404.
- Cookie requests that change things need `sameOrigin` (ch.77). Bearer requests don't.
- Signed out / offline / server down: the existing 保存 button, 開く, and drafts work exactly as before, and the new items are hidden.
- The exe page never sees the token. Only the app's own page may call the new IPC (`isAppURL`).
- User-facing words are plain Japanese. Exact copy:
  - `too_many`: 「保存できる作品は30個までです。いらない作品を消してから保存してください。」
  - `too_big`: 「この作品は大きすぎて保存できません（1人20MBまで）。いらない作品を消すか、「保存」でJSONファイルに残してください。」
  - `server_full`: 「今はサーバーがいっぱいで保存できません。「保存」でJSONファイルに残してください。」
  - network / other: 「今は保存できません。時間をおいて試してください。作業中の作品はそのまま残っています。」
  - delete confirm: 「「{title}」を消します。元に戻せません。」
  - 409: 「この作品は、別の場所でもっと新しく保存されています。上書きしますか？」
- Never write the owner's personal Gmail anywhere. The contact address is levelstudioai@gmail.com.

## Review Focus

1. Signed out mid-session (the session expired, or signed out in another tab) and then 保存 → 401. Expect a message telling them to log in again, the account button flips to signed out, and the work is kept. Test in Task 3 (`save maps 401 to signed_out`).
2. A saved stage that no longer opens (damaged, or an older format that `validateProjectImport` rejects). Expect 「この作品は開けませんでした」 and the current work untouched. Test in Task 4 (`openCloudStage rejects bad JSON without touching the workspace`).
3. A title with emoji, or of exactly 60 or 61 characters. Client and server must count the same way. Tests in Task 1 (`title limits`) and Task 3 (`defaultTitle`).
4. A stage over 20 MB. Refuse it in the page before uploading, with the same message the server gives. Test in Task 3 (`save refuses over 20MB before sending`).
5. A stage exactly 1,000,000 or 2,000,001 bytes (chunk edges). It must round-trip byte for byte. Test in Task 1 (`chunk edges round-trip`).

---

### Task 1: Server: tables, limits and the /api/stages API

**Files:**
- Create: `migrations/0002_stages.sql`, `functions/_lib/stages.js`, `functions/api/stages/index.js`, `functions/api/stages/[id].js`
- Modify: `tests/helpers/d1Stub.mjs` (only if BLOB binding/reading needs it)
- Test: `tests/stagesApi.test.mjs`

**Interfaces:**
- Consumes: `getUser(context)`, `readSessionToken`, `sameOrigin` (`functions/_lib/session.js`), `json(body, status, headers)` (`functions/_lib/handlers.js`).
- Produces:
  - `LIMITS = { count: 30, bytes: 20971520, siteBytes: 419430400, chunk: 1000000, title: 60 }`
  - `checkTitle(raw) -> string | null` (trimmed title, or null if bad)
  - `handleList(ctx)`, `handleCreate(ctx, {now})`, `handleRead(ctx)`, `handleReplace(ctx, {now})`, `handleRename(ctx, {now})`, `handleDelete(ctx)`. `ctx` is the Pages context (`params.id` for the `[id]` ones).
  - Stage JSON shape: `{ id, title, bytes, createdAt, updatedAt }`. The list returns `{ stages: [...newest first], usage: { count, bytes }, limits: { count, bytes } }`.
  - Request headers: `X-Stage-Title` (encodeURIComponent) and, on PUT, `X-Stage-Base` (the `updatedAt` it last read, or `force`).

- [ ] **Step 1: Write the failing tests** in `tests/stagesApi.test.mjs`. Use `createTestDB()`, a user plus web cookie from `upsertUser` / `createSession`, and `gzipSync` for the bodies. Tests:
  - `create, list, read round-trip`: POST returns 200 `{stage}`. The list has it with `usage.count === 1`. GET returns `content-type: application/gzip` and bytes equal to what was sent.
  - `chunk edges round-trip`: bodies of 1,000,000 and 2,000,001 bytes (a gzip header `1f 8b` followed by random bytes) come back identical, with 1 and 3 rows in `stage_chunks`.
  - `replace overwrites and drops old chunks`: a 2.5 MB body then a 10 KB body leaves 1 chunk. `updatedAt` grows.
  - `replace with an old base is 409 newer_on_server; force wins`.
  - `rename`: PATCH `{title:'新しい名前'}` → 200. A bad title → 400 `bad_title`.
  - `delete removes the stage and its chunks`: afterwards GET is 404 and `stage_chunks` has 0 rows.
  - `another person's stage is 404 for read, replace, rename, delete`.
  - `signed out is 401 everywhere`. `cookie writes from another origin are 403`. `bearer writes need no origin`.
  - `title limits`: `'a'.repeat(60)` ok, 61 → bad. 60 emoji (`'🌲'.repeat(60)`) ok. `''`, `'   '`, and `'a\nb'` → bad. Surrounding spaces are trimmed.
  - `not gzip is 400 not_gzip`.
  - `limits`: the 31st create → 413 `too_many`. Over 20 MB in total (seed rows directly with large `bytes` values) → 413 `too_big`. Site total over 400 MB → 507 `server_full`. A replace that shrinks a stage is allowed even when the site is full.
- [ ] **Step 2: Run** `node --test tests/stagesApi.test.mjs`. Expected: FAIL (module not found).
- [ ] **Step 3: Write `migrations/0002_stages.sql`** with the tables from spec 5-1, plus `CREATE INDEX stages_user ON stages(user_id, updated_at)`.
- [ ] **Step 4: Implement `functions/_lib/stages.js`.**
  - Saving is one `db.batch([...])`: on replace, delete the old chunks; then upsert the `stages` row; then insert the chunks.
  - Read the chunks `ORDER BY n` and join them with `new Uint8Array(row.data)`. Real D1 returns a BLOB as a number array; the stub returns a Uint8Array.
  - Count the limits with `SELECT COUNT(*), COALESCE(SUM(bytes),0) … WHERE user_id = ?` and the site-wide `SUM(bytes)`. For a replace, compare the new total minus the stage's old bytes.
  - Delete is `DELETE FROM stages WHERE id = ? AND user_id = ?` plus an explicit chunk delete in the same batch. The stub keeps `foreign_keys` on, but don't rely on that alone.
  - Route files are one-liners, like `functions/api/auth/*.js`: `index.js` exports `onRequestGet` and `onRequestPost`; `[id].js` exports `onRequestGet`, `onRequestPut`, `onRequestPatch` and `onRequestDelete`.
- [ ] **Step 5: Run** `node --test tests/stagesApi.test.mjs tests/authSchema.test.mjs`. Expected: PASS. If `authSchema` lists the tables, update it for the two new ones.
- [ ] **Step 6: Commit** `stages: D1 tables and /api/stages (ch.78)`.

### Task 2: Desktop: the main process talks to /api/stages for the page

**Files:**
- Create: `desktop/stageFlow.mjs`
- Modify: `desktop/accountFlow.mjs` (expose `token()`), `desktop/application.mjs`, `desktop/preload.cjs`, `tools/package_desktop.mjs` (ship `stageFlow.mjs`)
- Test: `tests/desktopStageFlow.test.mjs`, `tests/desktopAccountWiring.test.mjs` (update "only the four account calls")

**Interfaces:**
- Consumes: Task 1's HTTP API.
- Produces:
  - `createAccountFlow(...)` also returns `token(): Promise<string|null>`. It also forgets the token on a 401 from stages, through the existing `me()` path.
  - `createStageFlow({ server, fetch, token, shortMs = 15000, longMs = 120000 })` returns `{ list(), save({ id?, title, base?, bytes: Uint8Array }), open(id), rename(id, title), remove(id) }`.
  - Results:
    - `list` → `{ ok: true, stages, usage, limits }`
    - `save` → `{ ok: true, stage }`
    - `open` → `{ ok: true, bytes: Uint8Array }`
    - `rename` / `remove` → `{ ok: true }` (rename also returns the stage)
    - errors → `{ ok: false, code }`. `code` is a server code, `signed_out` (no token), `network`, or `timeout`.
  - IPC channels `stages:list`, `stages:save`, `stages:open`, `stages:rename`, `stages:remove`. Preload: `levelStudioDesktop.stages.{list,save,open,rename,remove}`.

- [ ] **Step 1: Write failing tests** with a fake fetch, in the style of `tests/desktopAccountFlow.test.mjs`:
  - `adds the Bearer token and the title header`
  - `no token → signed_out without calling fetch`
  - `a server that never answers ends as timeout` (shortMs 100)
  - `open returns the bytes`
  - `error codes from the server come through`
  - In the wiring test: preload exposes the four account calls plus the five stage calls and nothing else; `application.mjs` registers the five channels behind `isAppURL`; the package ships `stageFlow.mjs`.
- [ ] **Step 2: Run** `node --test tests/desktopStageFlow.test.mjs tests/desktopAccountWiring.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** Use the same deadline wrapper as `accountFlow` (move `withDeadline` into an exported helper in `accountFlow.mjs` and import it). In `application.mjs`, `registerAccount` also builds the stage flow with `token: flow.token` and registers the channels with the same `handle` guard (handlers that take arguments: `(event, ...args)`).
- [ ] **Step 4: Run the same tests plus `tests/desktopAccountFlow.test.mjs`.** Expected: PASS.
- [ ] **Step 5: Commit** `desktop: stage calls through the main process (ch.78)`.

### Task 3: Page client: src/core/stageCloud.js

**Files:**
- Create: `src/core/stageCloud.js`
- Test: `tests/stageCloud.test.mjs`

**Interfaces:**
- Consumes: Task 1's API (web) and Task 2's `levelStudioDesktop.stages` (desktop).
- Produces:
  - `createStageCloud({ fetchImpl, desktop, timeoutMs = 15000, longMs = 120000 })` returns `{ list(), save({ id?, title, base?, project }), open(id) -> { ok, project } , rename(id, title), remove(id) }`. `project` is the plain object the 保存 button writes. The client gzips with `CompressionStream` and gunzips + `JSON.parse`s with `DecompressionStream`. Results have the same `{ ok, code }` shape as Task 2.
  - `STAGE_LIMITS` (same numbers as the server), `checkTitle(raw)`, the same rule as the server (copy it; the browser bundle can't import `functions/`).
  - `defaultTitle(inputText)`: the first line of the sentence, trimmed and cut to 60 code points; `'無題の作品'` when empty.
  - `formatBytes(n)`: `'120KB'` / `'1.5MB'`. `formatSavedAt(ms, now)`: `'12月13日 15:20'`.
  - `messageFor(code)` returns the exact copy from Global Constraints. `signed_out` → 「ログインが切れました。もう一度ログインしてください。作業中の作品はそのまま残っています。」

- [ ] **Step 1: Write failing tests:**
  - `web list/save/open/rename/remove call the right URLs, methods and headers`
  - `save gzips and open gunzips back to the same project`
  - `save refuses over 20MB before sending` (fetch is never called; code `too_big`)
  - `save maps 401 to signed_out`
  - `a server that never answers → timeout`
  - `desktop client never calls fetch and passes Uint8Array bytes`
  - `defaultTitle` (with `'🌲'.repeat(70)` → 60 code points)
  - `formatBytes`, `formatSavedAt`
  - `messageFor covers every server code`
- [ ] **Step 2: Run** `node --test tests/stageCloud.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** (web calls `credentials: 'same-origin'` with `AbortSignal.timeout`, like `src/core/account.js`).
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `stageCloud: page client for account saving (ch.78)`.

### Task 4: Screens: editor account panel, the saved-works list, the top page section

**Files:**
- Create: `src/components/CloudStages.jsx` (the list with usage, open / rename / delete, used by the dialog and the top page), `src/cloudStages.css`
- Modify: `src/components/AccountButton.jsx` (signed-in panel: 「サーバーに保存」, 「別の作品として保存」, 「保存した作品」; props `cloud` below; report the account state upward with `onAccountChange`), `src/components/TopToolbar.jsx` (pass `cloud` through), `src/LandingPage.jsx` (section under 保存した作業を再開), `src/App.jsx`
- Test: `tests/cloudStagesUi.test.mjs` (pure helpers plus static source checks, as the ch.77 tests do)

**Interfaces:**
- Consumes: Task 3.
- Produces, in `App.jsx`:
  - `buildProjectFile()`: what `handleSaveProject` stringifies today, i.e. `packProject(finalData)`. Extract it and make `handleSaveProject` use it.
  - `openProjectData(project) -> boolean`: the body of `handleLoadProject`'s `onload`. `handleLoadProject` uses it too.
  - `cloudLink` state `{ documentId, stageId, title, updatedAt } | null`. 「サーバーに保存」 replaces when `cloudLink.documentId === documentId`, otherwise creates. Opening a cloud stage sets it. Opening a file or making a new stage leaves it stale (documentId changes).
  - The `cloud` prop for AccountButton: `{ save(asNew), openList() }` in the editor; omitted on the top page.

- [ ] **Step 1: Write failing tests:**
  - `openCloudStage rejects bad JSON without touching the workspace`: test `prepareCloudOpen(project)` in `stageCloud.js`. It runs `validateProjectImport` and returns `{ ok:false, code:'bad_stage' }` instead of throwing, and `messageFor('bad_stage')` → 「この作品は開けませんでした。」. Add it to Task 3's file if that keeps it pure.
  - Source checks:
    - AccountButton renders the three items only when `account.status === 'signed_in'` and `cloud` is given.
    - LandingPage renders `<CloudStages` only for a signed-in account.
    - `handleSaveProject` and the cloud save both call `buildProjectFile()`.
    - Delete goes through `window.confirm` with the exact copy.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** the screens following spec 5-4. The 409 path asks with the exact copy and retries with `base: 'force'`. The usage line reads 「使っている量：{formatBytes(bytes)} / 20MB（{count}個 / 30個）」. A busy state shows 「保存しています…」 or 「読み込んでいます…」. Opening calls `canLeaveWorkspace()` first. The top page's 開く puts the stage into the editor (`setIsEditorStarted(true)` after `openProjectData`).
- [ ] **Step 4: Run** `npm run build` (the bundle must compile) and `node --test tests/cloudStagesUi.test.mjs tests/stageCloud.test.mjs tests/accountClient.test.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `ui: save to the account, saved-works list, top page section (ch.78)`.

### Task 5: Words, docs and the local real check

**Files:**
- Modify: `public/privacy.html` (spec 5-6), `src/LandingPage.jsx` (FAQ and the comparison note: add 「ログインすれば、アカウントに保存して別の端末やアプリ版でも開けます。」 and keep the JSON wording), `docs/diorama-engine-2026-11-12.md` (chapter 78: what was built, limits, traps), `tools/check_sign_in_ready.mjs` (also check that `migrations/0002_stages.sql` exists)
- Test: `tests/signInReady.test.mjs` (update if it reads privacy copy)

- [ ] **Step 1: Make the edits.** Run `node tools/check_sign_in_ready.mjs`. Expected: no problems.
- [ ] **Step 2: Local real check.**
  - Run `npx wrangler d1 migrations apply level-studio --local`, then `npm run build`, then `npx wrangler pages dev dist`. Use a launch.json entry if needed; `.dev.vars` already holds the client id.
  - In the browser pane: sign in, save, list, rename, open, delete. Also save a large town stage, and confirm 409 by saving from two tabs.
  - Fix anything found, test-first.
- [ ] **Step 3: Full suite in the background** (`npm test`, about 56 minutes). Expected: all pass. Report any failure by name.
- [ ] **Step 4: Commit** `docs+copy: account saving (ch.78)`.

### Task 6: Hand to the owner

- [ ] Ask the owner to try the real thing: web via local `wrangler pages dev` or a preview, and the exe dev build with `LEVEL_STUDIO_SERVER`.
- [ ] Only with the owner's OK:
  - Apply the migration remotely: `npx wrangler d1 migrations apply level-studio --remote` (the owner signs in to Cloudflare).
  - Merge to master. Push the public repo. Release the exe (0.1.94; keep only 3 releases).
  - Run `node tools/check_sign_in_ready.mjs` before publishing.
