import { Suspense, lazy, useState } from 'react';
import LandingPage from './LandingPage.jsx';
import { DIORAMA_STARTERS, CATALOG, catalogRequest } from './diorama/catalog.js';
import { readDrafts } from './core/draftStorage.js';
import EditorRecoveryBoundary from './components/EditorRecoveryBoundary.jsx';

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
  return launch ? (
    <EditorRecoveryBoundary onBack={() => { setRecovery(readDrafts()); setLaunch(null); }}>
    <Suspense fallback={<div role="status" className="ls-boot"><img src={`${import.meta.env.BASE_URL}brand/logo-mark-128.webp`} alt="" width="64" height="64" /><span>エディタを読み込んでいます…</span></div>}>
      <Editor initialWorkspace={launch.workspace} initialDraft={launch.draft} initialDiorama={launch.diorama} />
    </Suspense>
    </EditorRecoveryBoundary>
  ) : <LandingPage scenes={DIORAMA_STARTERS} drafts={recovery.drafts} storageWarning={recovery.error} onRestoreDraft={draft => setLaunch({ draft })} onLaunch={() => setLaunch({})}
    onSelectScene={scene => setLaunch({ diorama: { ...catalogRequest(scene.entry), useAI: false, catalogName: scene.title } })} />;
}
