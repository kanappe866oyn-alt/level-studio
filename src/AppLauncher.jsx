import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import LandingPage from './LandingPage.jsx';
import { DIORAMA_STARTERS, CATALOG, catalogRequest } from './diorama/catalog.js';
import { readDrafts } from './core/draftStorage.js';
import EditorRecoveryBoundary from './components/EditorRecoveryBoundary.jsx';
import { createStageCloud, prepareCloudOpen } from './core/stageCloud.js';
import { createGalleryCloud } from './core/galleryCloud.js';
import { pageFromHash } from './pageHash.js';
import { openForWalk, tryOrigin } from './gallery/playOnly.js';
import { resetGalleryState } from './gallery/galleryState.js';

const Editor = lazy(() => import('./App.jsx'));
// (2026-12-20) the how-to page; #guide opens it straight away (a link to it can be shared)
const GuidePage = lazy(() => import('./guide/GuidePage.jsx'));
// (2026-12-22) and #gallery opens the school gallery the same way
const GalleryPage = lazy(() => import('./gallery/GalleryPage.jsx'));
const pageInUrl = () => { try { return pageFromHash(window.location.hash); } catch { return null; } };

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
  const [page, setPage] = useState(pageInUrl); // 'guide' | 'gallery' | null
  useEffect(() => {
    const follow = () => setPage(pageInUrl());
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  const openPage = name => { if (window.location.hash !== `#${name}`) window.location.hash = name; setPage(name); };
  const closePage = () => {
    setPage(null);
    if (pageFromHash(window.location.hash)) history.replaceState(null, '', window.location.pathname + window.location.search);
  };
  const galleryCloud = useMemo(() => createGalleryCloud(), []);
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
  // (2026-12-22) the school gallery: a picture opens the editor play-only and walks at once (#gallery stays, so Esc comes
  // back to the same list); 「この1文で作ってみる」 and 「エディタで開く」 leave the gallery for the usual editor.
  // A new key gives each of these a fresh editor.
  const [launchKey, setLaunchKey] = useState(0);
  const openEditor = next => { setLaunchKey(key => key + 1); setLaunch(next); };
  const leaveGallery = () => { resetGalleryState(); closePage(); };
  const walkGallery = async item => {
    const walk = await openForWalk(galleryCloud, item);
    if (walk) openEditor({ gallery: walk });
  };
  const tryGallery = item => {
    void galleryCloud.count('try', item.id);
    leaveGallery();
    openEditor({ galleryTry: tryOrigin(item) });
  };
  const editGalleryCopy = walk => { leaveGallery(); openEditor({ galleryCopy: walk }); };
  const pageBoot = <div role="status" className="ls-boot"><span>読み込んでいます…</span></div>;
  if (page === 'guide' && !launch) return <Suspense fallback={pageBoot}><GuidePage backLabel="トップへ戻る" onBack={closePage} /></Suspense>;
  if (page === 'gallery' && !launch) return <Suspense fallback={pageBoot}><GalleryPage cloud={galleryCloud} backLabel="トップへ戻る" onBack={closePage} onWalk={walkGallery} onTry={tryGallery} /></Suspense>;
  return launch ? (
    <EditorRecoveryBoundary onBack={() => { setRecovery(readDrafts()); setLaunch(null); }}>
    <Suspense fallback={<div role="status" className="ls-boot"><img src={`${import.meta.env.BASE_URL}brand/logo-mark-128.webp`} alt="" width="64" height="64" /><span>エディタを読み込んでいます…</span></div>}>
      <Editor key={launchKey} initialWorkspace={launch.workspace} initialDraft={launch.draft} initialDiorama={launch.diorama} initialCloudStage={launch.cloudStage}
        initialGallery={launch.gallery} initialGalleryTry={launch.galleryTry} initialGalleryCopy={launch.galleryCopy} 
        onGalleryBack={() => setLaunch(null)} onGalleryTry={tryGallery} onGalleryEdit={editGalleryCopy} />
    </Suspense>
    </EditorRecoveryBoundary>
  ) : <LandingPage scenes={DIORAMA_STARTERS} drafts={recovery.drafts} storageWarning={recovery.error} onRestoreDraft={draft => setLaunch({ draft })} onLaunch={() => setLaunch({})}
    account={account} onAccountChange={setAccount} accountRefreshKey={accountRefreshKey}
    cloudStages={stageCloud} onOpenCloudStage={openCloudStage} onSignedOut={refreshAccount} onOpenGuide={() => openPage('guide')} onOpenGallery={() => openPage('gallery')} gallery={galleryCloud}
    onSelectScene={scene => setLaunch({ diorama: { ...catalogRequest(scene.entry), useAI: false, catalogName: scene.title } })} />;
}
