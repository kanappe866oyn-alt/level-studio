import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import LandingPage from './LandingPage.jsx';
import { DIORAMA_STARTERS, CATALOG, catalogRequest } from './diorama/catalog.js';
import { readDrafts } from './core/draftStorage.js';
import EditorRecoveryBoundary from './components/EditorRecoveryBoundary.jsx';
import { createStageCloud, prepareCloudOpen } from './core/stageCloud.js';

const Editor = lazy(() => import('./App.jsx'));

// The top page: open the editor, restore a saved draft, or start from one of the checked diorama maps
// (it is generated in the editor, the same way as from the generator panel).
// Developer entry: ?diorama=<catalog id> opens the editor straight on that checked map (used by the tools).
function launchFromUrl() {
  try {
    const id = new URLSearchParams(window.location.search).get('diorama');
    const entry = id && CATALOG.find(e => e.id === id);
    return entry ? { diorama: { ...catalogRequest(entry), useAI: false, catalogName: entry.name } } : null;
  } catch { return null; }
}

export default function AppLauncher() {
  const [launch, setLaunch] = useState(launchFromUrl);
  const [recovery, setRecovery] = useState(() => readDrafts());
  // (2026-12-13, ch.78) a fresh visit sees this top page, so it also shows the stages saved to the account. A stage is
  // read and checked here; the editor then opens exactly that and links it, so 「サーバーに保存」 overwrites it.
  const stageCloud = useMemo(() => createStageCloud(), []);
  const [account, setAccount] = useState(null);
  const [accountRefreshKey, setAccountRefreshKey] = useState(0);
  const refreshAccount = useCallback(() => setAccountRefreshKey(key => key + 1), []);
  const openCloudStage = async (stage) => {
    const result = await stageCloud.open(stage.id);
    if (!result.ok) return result;
    const prepared = prepareCloudOpen(result.project);
    if (!prepared.ok) return prepared;
    setLaunch({ cloudStage: { project: prepared.project, stageId: stage.id, title: result.title || stage.title, updatedAt: result.updatedAt ?? stage.updatedAt, userId: account?.user?.id } });
    return { ok: true };
  };
  return launch ? (
    <EditorRecoveryBoundary onBack={() => { setRecovery(readDrafts()); setLaunch(null); }}>
    <Suspense fallback={<div role="status" className="ls-boot"><img src={`${import.meta.env.BASE_URL}brand/logo-mark-128.webp`} alt="" width="64" height="64" /><span>エディタを読み込んでいます…</span></div>}>
      <Editor initialWorkspace={launch.workspace} initialDraft={launch.draft} initialDiorama={launch.diorama} initialCloudStage={launch.cloudStage} />
    </Suspense>
    </EditorRecoveryBoundary>
  ) : <LandingPage scenes={DIORAMA_STARTERS} drafts={recovery.drafts} storageWarning={recovery.error} onRestoreDraft={draft => setLaunch({ draft })} onLaunch={() => setLaunch({})}
    account={account} onAccountChange={setAccount} accountRefreshKey={accountRefreshKey}
    cloudStages={stageCloud} onOpenCloudStage={openCloudStage} onSignedOut={refreshAccount}
    onSelectScene={scene => setLaunch({ diorama: { ...catalogRequest(scene.entry), useAI: false, catalogName: scene.title } })} />;
}
