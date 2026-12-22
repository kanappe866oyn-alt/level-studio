import { FEELINGS_SCHEMA } from './core/requestFeelings.js';
import {createSpatialWorld} from './core/spatialGeometry.js';
import {resolvePlayStart} from './core/playStart.js';
import { generationThinking } from './core/generationThinking.js';
import { GENERATION_BRIEF_SCHEMA } from './core/generationFidelity';
import { COMPOSITION_FINISH_SCHEMA } from './core/compositionFinishing.js';
import { STAGE_SHELL_SCHEMA } from './core/stageShell.js';
import { readGenerationJSON } from './core/generationErrors';
// src/App.jsx

import React, { useState, useRef, useMemo, useCallback } from 'react';
import { MISSING_ASSET_EVENT } from './core/missingAssets.js';

import { Canvas } from '@react-three/fiber';
import ClipAbove from './components/ClipAbove.jsx';

import { OrbitControls, Grid, TransformControls, useProgress } from '@react-three/drei';
import StageLighting from './components/StageLighting';
import SceneSky from './components/SceneSky';
import { resolveAtmosphere, atmosphereFog, sunDirection } from './core/stageAtmosphere.js';
import { RENDER_QUALITY } from './core/renderQuality';
import { RenderPerformanceSampler, RenderPerformanceReadout } from './components/RenderPerformance';
import StageViewController from './components/StageViewController';
import StageCaptureBridge from './components/StageCaptureBridge';
import { runVisualReview, visualReviewSummary, createStructureValidator } from './core/visualReview';
import { walkingViews, derivedWalkingViews, spatialWalkingViews, matchingPlayDirection, eyeLevelView } from './core/stageViews';
import { presentationViews, stageFocus } from './core/stagePresentation.js';
import { terrainViews } from './core/terrainViews.js';
import { stageAmbience, dimHex } from './core/stageAmbience.js';
import { hasNatureAppearance } from './core/natureAppearance';

import { GoogleGenerativeAI } from "@google/generative-ai";

import { validateProjectImport } from './core/projectImport';
import { GENERATION_TIMEOUT_MS } from './core/abortable';



import './theme.css';
import './editor-skin.css';
import LandingPage from './LandingPage';
import { createEmptyLogs } from './core/sampleProjects';
import SampleGenerationOverlay from './components/SampleGenerationOverlay.jsx';
import { readDrafts, validateDraft } from './core/draftStorage';
import { useAutosave } from './core/useAutosave';
import { serializeSceneForAI } from './core/sceneSerialization';
import { reviewPrompt, REVIEW_SCHEMA } from './core/reviewPrompt';



import GameObject from './components/GameObject';
import DioramaObject from './components/DioramaObject';
import GroundCover from './components/GroundCover.jsx';
import IndoorCeiling from './components/IndoorCeiling.jsx';
import { planCeiling, CEILING_ON } from './diorama/render/ceiling.js';
import { RENDER_ENV } from './diorama/render/foliage.js';
import { DioramaEnvironment, DioramaCameraRig } from './components/DioramaEnvironment';
import { DioramaGenerator, DioramaReportCard } from './components/DioramaPanel';
import { generateDiorama, recheckDiorama, rerollPiece, fidelityScore } from './diorama/generate.js';
import { joinAreas, generateJoined, generateWorld } from './diorama/join.js';
import { editorSeed } from './diorama/seeds.js';
import { townWanted } from './diorama/town.js';
import { vehicleSpots } from './diorama/vehicles.js';
import { joinedAreas } from './diorama/areas.js';
import { requestBlueprint, reusableBlueprint, pressKeepsLocal, blueprintFailure, failingAI, requestEditReading, requestReadingViaProxy, PROXY_NOT_ASKED } from './diorama/ai.js';
import { createAIProxy } from './core/aiProxy.js';
import { chooseAIRoute, proxyCanRead, proxyBlockKind, PROXY_STOP_KINDS, expireUsageAtReset, usageFrom, usageAfterAsk, ownKeyOutcome } from './core/aiRoute.js';
import { usageLine, failureNote, signInHint, reviewFailureNote, proxyReason, ownKeyNote, withOwnKeyFailNote, OWN_KEY_SUMMARY, withRegisterHint } from './core/aiUsageText.js';
import { applyEdit } from './diorama/regenerate.js';
import { effectivePlan } from './diorama/planPatch.js';
import { readEditLocal, unitWords } from './diorama/editWords.js';
import { analyzeSightlines, proposeCover } from './diorama/sightlines.js';
import { addPiece, duplicatePiece, rerollEdited, checkChange, stageMode } from './diorama/editing.js';
import { addModelPiece, applyModelLook, restoreLook, readGlb } from './diorama/userModels.js';
// (2026-12-09, docs chapter 67) the model shelf: labelled own models, used by the generator and to change every thing of a label
import { applyShelf, removeShelf, readShelfWords, countsLine, shelfTag } from './diorama/modelShelf.js';
import { listShelf, putShelf, deleteShelf, seedSamples, readShelfUse, writeShelfUse, glbDataUrl } from './core/modelShelfStore.js';
import { readPrints, recordPrint } from './core/stageMemory.js';
import { generateNovel } from './diorama/novelBuild.js';
import { stageFingerprint, stageCell } from './diorama/novelty.js';
import { publicAssetUrl } from './core/publicAssetUrl.js';
import { packProject } from './core/modelData.js';
import DioramaEditBar from './components/DioramaEditBar';
import StageStateOverlay from './components/StageStateOverlay';
import { useOverlayRects } from './components/useOverlayRects';
import { DIORAMA_STARTERS, CATALOG, catalogRequest } from './diorama/catalog.js';
import { resolveTheme } from './diorama/themes.js';
import { Kit } from './diorama/kit.js';
import SightlineOverlay from './components/SightlineOverlay';
import { applyNativeModelSize } from './core/modelSizing';
import { TERRAIN_MODEL_ROLES } from './core/modelGrounding';
import { selectNativePropModel } from './core/modelCatalog.js';
import DummyCharacter from './components/ReferenceCharacter';
import AISettings from './components/AISettings';
// (2026-12-20) その他の操作 › 操作ガイド opens the how-to page over the editor (the work stays); loaded only when opened
const GuidePage = React.lazy(() => import('./guide/GuidePage.jsx'));
// (2026-12-22) その他の操作 › 学内ギャラリー opens the school gallery the same way
const GalleryPage = React.lazy(() => import('./gallery/GalleryPage.jsx'));
import { createShareCloud, SHARE_TEXT } from './core/shareCloud.js';
import { createGalleryCloud, publishableProject, thumbFromCanvasDataUrl, GALLERY_MESSAGES } from './core/galleryCloud.js';
// (2026-12-22) walking a gallery work (play-only), 「この1文で作ってみる」 and その他の操作 › 学内に公開
import { playOnlyFlags, tryOrigin, originForPublish, publishSentence, publishTitle, publishBlocker, openForWalk, walkFailureMessage, playOnlyHint, galleryOriginAfter, stoppedEarly, hasOwnSentence, PLAY_ONLY_TEXT } from './gallery/playOnly.js';
import { resetGalleryState, setGalleryState } from './gallery/galleryState.js';
import './gallery/playOnly.css';
const PublishDialog = React.lazy(() => import('./gallery/PublishDialog.jsx'));
import { appendEditHistory } from './core/editHistory.js';
import { DEFAULT_CLOUD_MODEL } from './core/modelProfiles';
import { readSessionKey, explainAIError, shouldRetryAIError } from './core/aiSettings';

import TopToolbar from './components/TopToolbar';
import { CloudSaveDialog, CloudStagesDialog } from './components/CloudStages.jsx';
import { createStageCloud, prepareCloudOpen, messageFor, defaultTitle, cloudSaveTarget } from './core/stageCloud.js';

import BottomControl from './components/BottomControl';

import SidebarLeft from './components/SidebarLeft';

import SidebarRight from './components/SidebarRight';
import ConnectionPreview from './components/ConnectionPreview.jsx';
import { removeConnection, sceneSignature } from './core/stairConnection.js';
import { planConnection, applyConnection } from './core/connectionKinds.js';
import { roadEndsOf, roadPathsOf } from './core/generatedConnections.js';

import FPSController from './components/FPSController';
import PlayTargets from './components/PlayTargets';



import {

  MODE_CONFIG,

  SEMANTIC_PREFABS,


  validateObjects,



  inspectCollisions,

  calculateRank,



} from './core/rules';



import { analyzeWalkability } from './core/walkability';
import { CITY_PLAN_SCHEMA } from './core/cityGenerator';
import { SPATIAL_PLAN_SCHEMA } from './core/spatialPlan.js';
import { runSpatialCheckAsync } from './core/spatialCheckAsync.js';
import { spatialProblemView } from './core/spatialProblemView.js';
import SpatialProblemOverlay from './components/SpatialProblemOverlay.jsx';
import { proposeSpatialCover } from './core/spatialCoverProposal.js';
import SpatialRouteOverlay from './components/SpatialRouteOverlay.jsx';
import { NATURE_PLAN_SCHEMA, canonicalNaturePlan } from './core/natureGenerator';
import { NATURE_BRIEF_SCHEMA } from './core/natureRequestBrief.js';
import { requestNatureJSON, NATURE_AI_STEPS } from './core/natureAIRequest.js';
import { regroundTerrainObjects } from './core/spatialGeometry';
import { updateStageGround } from './diorama/render/geometry.js';






const API_KEY = import.meta.env.DEV ? (import.meta.env.VITE_GEMINI_API_KEY || '') : '';



// (2026-12-22) school gallery: initialGallery = { item, project, title, sentence } opens play-only (no panels, no toolbar,
// no autosave, walking at once; onGalleryBack on Esc). initialGalleryTry = tryOrigin(item) builds its sentence;
// initialGalleryCopy = a walked work opened as a new unsaved work. onGalleryTry / onGalleryEdit leave the play-only editor.
export default function App({ initialWorkspace: preparedWorkspace = null, initialDraft = null, initialDiorama = null, initialCloudStage = null,
  initialGallery = null, initialGalleryTry = null, initialGalleryCopy = null, onGalleryBack = null, onGalleryTry = null, onGalleryEdit = null }) {
  const [playOnly] = useState(() => playOnlyFlags(initialGallery));
  const [initialWorkspace] = useState(() => initialDraft ? validateDraft(initialDraft) : preparedWorkspace);
  const [sampleJob, setSampleJob] = useState(null), sampleControllerRef = useRef(null);
  React.useEffect(() => () => sampleControllerRef.current?.abort(), []);
  const [documentId, setDocumentId] = useState(() => initialWorkspace?.id || crypto.randomUUID());
  const activeWorkspaceRef = useRef(documentId);
  activeWorkspaceRef.current = documentId;
  const [hasOpenedProject, setHasOpenedProject] = useState(!!initialWorkspace);
  // (2026-12-13, ch.78) saving stages to the account. `account` is reported by AccountButton; a new refresh key makes
  // it ask the server again (a stage call answered signed_out). cloudLink ties this very work (documentId) to the
  // saved stage that 「サーバーに保存」 overwrites; opening a file or making a new stage changes documentId, so it goes stale.
  const stageCloud = useMemo(() => createStageCloud(), []);
  const galleryCloud = useMemo(() => createGalleryCloud(), []);
  const shareCloud = useMemo(() => createShareCloud(), []);
  // (2026-12-22, ch.94) a work opened from a share link (?share=): play-only like a gallery work, but back goes to the top page
  const sharedWalk = !!initialGallery?.item?.shared;
  const [account, setAccount] = useState(null);
  const [accountRefreshKey, setAccountRefreshKey] = useState(0);
  const refreshAccount = useCallback(() => setAccountRefreshKey(key => key + 1), []);
  // (2026-12-22) entry: the history entry (objects) the stage was saved or opened at; another one = changed since (学内に公開)
  const [cloudLink, setCloudLink] = useState(null); // { documentId, stageId, title, updatedAt, userId, entry }
  // (2026-12-22) the gallery work 「この1文で作ってみる」 started from (tryOrigin), a gallery work being walked over the
  // editor (a play-only editor drawn on top, so this work is not touched), and the 「学内に公開」 window
  // the link is also kept in the project file (metadata.galleryOrigin), so a saved or restored work keeps it
  const [galleryOrigin, setGalleryOrigin] = useState(() => initialGalleryTry ?? galleryOriginAfter('open', null, { metadata: initialWorkspace?.project.metadata }));
  const [galleryWalk, setGalleryWalk] = useState(null);
  const [publishing, setPublishing] = useState(null); // null | { blocked }
  // (2026-12-14, ch.79) AI through the proxy for a signed-in person without an own key (core/aiRoute.js): one client,
  // and the calls left ({ ready, used, limit, resetAt }), asked when the person signs in and set from every answer
  const signedIn = account?.status === 'signed_in';
  const signedInUserId = signedIn ? account?.user?.id || 'signed_in' : null;
  const aiProxy = useMemo(() => createAIProxy(), []);
  const [aiUsage, setAiUsage] = useState(null);
  const proxyUsage = signedIn ? aiUsage : null;
  // (2026-12-15, ch.80) `via`: which key's path the server took; any other than 'own' drops the kept registered key
  // (deleted elsewhere, unusable, at its limit), so the lines stop saying it is used
  const takeAIUsage = useCallback((usage, via) => setAiUsage(prev => usageAfterAsk(prev, usage, via)), []);
  // a proxy answer that says the session ended asks the account corner again (as ch.78 does); not ready stops asking
  // (until its resetAt passes or the usage is asked again)
  const noteProxyFailure = error => {
    if (error?.code !== 'AI_PROXY') return;
    if (error.proxyCode === 'signed_out') refreshAccount();
    if (error.proxyCode === 'not_ready') setAiUsage(prev => ({ ...prev, ...error.usage, ready: false }));
  };
  // the usage asked again (used up or not ready may have changed: a new day, the key set): the fresh one, or the kept one
  const askProxyUsage = async () => {
    const result = await aiProxy.usage();
    if (!result.ok) { if (result.code === 'signed_out') refreshAccount(); return proxyUsage; }
    const fresh = usageFrom(result);
    setAiUsage(fresh);
    return fresh;
  };
  // before a reading through the proxy: kept usage that says it cannot read is asked again (no extra call otherwise)
  const proxyUsageFor = async route => (route === 'proxy' && !proxyCanRead(proxyUsage) ? askProxyUsage() : proxyUsage);
  const [cloudSave, setCloudSave] = useState(null); // { asNew } while the name window is open
  const [showCloudList, setShowCloudList] = useState(false);

  const [isEditorStarted, setIsEditorStarted] = useState(true);



  const [compactEditor, setCompactEditor] = useState(() => window.matchMedia('(max-width: 700px)').matches);
  const [compactInputOpen, setCompactInputOpen] = useState(false);
  const [isLeftSidebarOpen, setIsLeftSidebarOpen] = useState(() => !window.matchMedia('(max-width: 700px)').matches);
  const [canvasFocused, setCanvasFocused] = useState(false);
  const [renderQuality, setRenderQuality] = useState('standard');
  // (2026-12-01, docs chapter 58) whether a GLB copy includes the ground cover (off: smaller and quicker to write)
  const [glbCover, setGlbCover] = useState(false);
  const [measuringPerformance, setMeasuringPerformance] = useState(false);
  const renderStatsRef = useRef(null);
  const quality = RENDER_QUALITY[renderQuality];
  const [showGrid, setShowGrid] = useState(true);

  const [isRightSidebarOpen, setIsRightSidebarOpen] = useState(() => !window.matchMedia('(max-width: 700px)').matches);
  React.useEffect(() => {
    const media = window.matchMedia('(max-width: 700px)');
    const changed = event => {
      setCompactEditor(event.matches);
      if (event.matches) { setIsLeftSidebarOpen(false); setIsRightSidebarOpen(false); }
    };
    media.addEventListener('change', changed);
    return () => media.removeEventListener('change', changed);
  }, []);
  const openLeftPanel = open => { setIsLeftSidebarOpen(open); if (compactEditor && open) setIsRightSidebarOpen(false); };
  const openRightPanel = open => { setIsRightSidebarOpen(open); if (compactEditor && open) setIsLeftSidebarOpen(false); };
  const closeCompactPanels = () => { setIsLeftSidebarOpen(false); setIsRightSidebarOpen(false); };



  const [aiMode, setAiMode] = useState("gemini");
  const [cloudModel, setCloudModel] = useState(DEFAULT_CLOUD_MODEL);

  const [userApiKey, setUserApiKey] = useState(() => {
    try { return readSessionKey(sessionStorage); } catch { return ''; }
  });
  const [showAISettings, setShowAISettings] = useState(false);
  const [localAIUrl, setLocalAIUrl] = useState('http://127.0.0.1:5000');
  const [aiConnection, setAIConnection] = useState({ status: 'idle', message: '' });
  // (2026-12-14, ch.79) the calls left are asked only when readings would go through the proxy (signed in, Gemini, no own
  // key), again for another person; the last person's usage is dropped first
  const proxyUserId = aiMode === 'gemini' && !(userApiKey.trim() || API_KEY) ? signedInUserId : null;
  // (2026-12-15, ch.80) asked again when a key was registered or deleted on the my page (the lines then follow it)
  const [aiUsageRefreshKey, setAiUsageRefreshKey] = useState(0);
  const refreshAIUsage = useCallback(() => setAiUsageRefreshKey(key => key + 1), []);
  React.useEffect(() => {
    setAiUsage(null);
    if (!proxyUserId) return undefined;
    let live = true;
    aiProxy.usage().then(result => { if (live && result.ok) setAiUsage(usageFrom(result)); });
    return () => { live = false; };
  }, [aiProxy, proxyUserId, aiUsageRefreshKey]);
  // (2026-12-14, ch.79) when the kept usage's day ends (resetAt) it is dropped, so the sentence box shows the AI on again;
  // (2026-12-15, ch.80) and asked again (when readings go through the proxy), so a registered key's lines come back
  React.useEffect(() => expireUsageAtReset(aiUsage, setAiUsage, { onExpire: refreshAIUsage }), [aiUsage, refreshAIUsage]);

  const [objects, setObjects] = useState(initialWorkspace?.project.objects || []);
  // (2026-12-01, docs chapter 59) the indoor types' ceiling, worked out from the stage's parts (render/ceiling.js)
  const ceilingPlan = useMemo(() => (CEILING_ON ? planCeiling(objects) : null), [objects]);
  // (2026-12-04, docs chapter 61 stage 2) a building with upper floors: the editor can leave the floors above out
  // (「1階だけ」「2階まで」…); the pieces of floor f carry diorama.floor = f. Test play always shows every floor.
  const floorCount = useMemo(() => 1 + objects.reduce((n, o) => Math.max(n, o.diorama?.floor || 0), 0), [objects]);
  const hasRoof = useMemo(() => objects.some(o => o.diorama?.roof), [objects]);
  // (2026-12-09, docs chapter 69) floors under the ground (diorama.floor -1, -2), a roof deck one walks out on (deck: the
  // top level), and what the roof piece is when it is not a building's roof (a cave's 岩の天井)
  const basementCount = useMemo(() => -objects.reduce((n, o) => Math.min(n, o.diorama?.floor || 0), 0), [objects]);
  const hasDeck = useMemo(() => objects.some(o => o.diorama?.deck), [objects]);
  const roofName = useMemo(() => objects.find(o => o.diorama?.roof && o.diorama?.roofName)?.diorama.roofName || null, [objects]);
  // (2026-12-10, docs chapter 71) a cave's 「中を見る」 cuts the picture above the passages' headroom (ClipAbove.jsx)
  const roofCut = useMemo(() => objects.find(o => o.diorama?.roof && Number.isFinite(o.diorama?.cutAt))?.diorama.cutAt ?? null, [objects]);
  const [floorView, setFloorView] = useState(0); // 0 = every floor, n = floors 1..n, -b = the floors from 地下b階 down
  React.useEffect(() => { setFloorView(0); }, [floorCount, hasRoof, basementCount]);
  const floorOf = obj => obj.diorama?.floor || 0;
  // (2026-11-30, docs chapter 57) worn soil along paths and at building feet, damp ground at the water (drawing only)
  React.useEffect(() => { updateStageGround(objects); }, [objects]);

  const [history, setHistory] = useState([initialWorkspace?.project.objects || []]);

  const [historyStep, setHistoryStep] = useState(0);

  const [inputText, setInputText] = useState(initialWorkspace?.editor.inputText ?? "");

  const [isLoading] = useState(false);
  const [generationStatus, setGenerationStatus] = useState('');
  const generationControllerRef = useRef(null);
  React.useEffect(() => () => generationControllerRef.current?.abort(), []);
  const handleCancelGeneration = () => generationControllerRef.current?.abort();

  const [isEvaluating, setIsEvaluating] = useState(false);

  const [editorMode, setEditorMode] = useState('transform');

  const [transformType, setTransformType] = useState('translate');

  const [selectedIds, setSelectedIds] = useState([]);

  const [orbitEnabled, setOrbitEnabled] = useState(true);

  const [showDummy, setShowDummy] = useState(initialWorkspace?.editor.showDummy ?? true);
  const [showGuide, setShowGuide] = useState(false);
  const showGuideRef = useRef(false); showGuideRef.current = showGuide; // the how-to page is open: no editor shortcuts under it
  const [showGallery, setShowGallery] = useState(false);
  // the gallery is open (or a gallery work is walked over the editor): no editor shortcuts under it
  const showGalleryRef = useRef(false); showGalleryRef.current = showGallery || !!galleryWalk;
  const [isExporting, setIsExporting] = useState(false);
  const exportInProgress = useRef(false);
  const [exportStatus, setExportStatus] = useState('');
  // (2026-11-23, docs chapter 47) the export notice goes away by itself after a while (it stayed behind the card and
  // under the test-play keys); a notice still in progress stays
  React.useEffect(() => {
    if (!exportStatus || /書き出しています/.test(exportStatus)) return undefined;
    const t = setTimeout(() => setExportStatus(''), 8000);
    return () => clearTimeout(t);
  }, [exportStatus]);
  const loadingModels = useProgress(state => state.active);
  // (2026-11-23, docs chapter 47) a built stage is being drawn: set when a build is applied, cleared once the models have
  // loaded and two frames have been drawn after that (at least 400 ms, so the loader has started)
  const [stageLoading, setStageLoading] = useState(false);
  React.useEffect(() => {
    if (!stageLoading || loadingModels) return undefined;
    let f1 = 0, f2 = 0;
    const t = setTimeout(() => { f1 = requestAnimationFrame(() => { f2 = requestAnimationFrame(() => {
      // (2026-11-24, docs chapter 49) how long the drawing took after the build was applied (the models loading)
      if (window.__dioramaTimes?.appliedAt && !window.__dioramaTimes.drawnMs) window.__dioramaTimes.drawnMs = Date.now() - window.__dioramaTimes.appliedAt;
      setStageLoading(false);
    }); }); }, 400);
    return () => { clearTimeout(t); cancelAnimationFrame(f1); cancelAnimationFrame(f2); };
  }, [stageLoading, loadingModels]);
  const [naturePlan, setNaturePlan] = useState(initialWorkspace?.project.metadata.nature_plan ? canonicalNaturePlan(initialWorkspace.project.metadata.nature_plan) : null);

  const [generationMode, setGenerationMode] = useState(initialWorkspace?.project.metadata.game_mode || "free");

  const [stageTheme, setStageTheme] = useState(initialWorkspace?.project.metadata.theme || "");

  const [isPartialEdit, setIsPartialEdit] = useState(initialWorkspace?.editor.isPartialEdit ?? false);
  const [, setAssemblyType] = useState('direct');

  const [isPlaying, setIsPlaying] = useState(false);
  const [viewRequest, setViewRequest] = useState({ kind: 'overview', revision: 0 });
  // Self review by looking: the review views are photographed and shown to the AI (see core/visualReview.js).
  const captureRef = useRef(null);
  const visualReviewController = useRef(null);
  const latestObjectsRef = useRef(null);
  const [isVisualReviewing, setIsVisualReviewing] = useState(false);
  const [visualReviewStatus, setVisualReviewStatus] = useState('');
  const [visualReviewTicket, setVisualReviewTicket] = useState(0);
  const [autoVisualReview, setAutoVisualReview] = useState(() => { try { return globalThis.localStorage?.getItem('world-studio-visual-review') !== '0'; } catch { return true; } });

  const [isLocked, setIsLocked] = useState(false);
  const [playProgress, setPlayProgress] = useState(null);
  // (2026-12-12, docs chapter 76) practice targets in an FPS test play: how many are down, and a short hit / miss mark
  const [targetCount, setTargetCount] = useState(null);
  const [shotMark, setShotMark] = useState(null);
  const [targetSound, setTargetSound] = useState(() => { try { return localStorage.getItem('level-studio-target-sound') !== '0'; } catch { return true; } });
  const toggleTargetSound = () => setTargetSound(previous => {
    const next = !previous;
    try { localStorage.setItem('level-studio-target-sound', next ? '1' : '0'); } catch { /* optional preference */ }
    return next;
  });
  const shotTimer = useRef(null);
  const handleShot = useCallback(kind => {
    clearTimeout(shotTimer.current);
    setShotMark({ kind, at: Date.now() });
    shotTimer.current = setTimeout(() => setShotMark(null), kind === 'hit' ? 380 : 160);
  }, []);

  const [dummyPos, setDummyPos] = useState(initialWorkspace?.editor.dummyPos || [0, 0, 0]);

  const [isDummySelected, setIsDummySelected] = useState(false);

  const dummyRef = useRef();

  const [dioramaSession, setDioramaSession] = useState(null);
  const [dioramaCamera, setDioramaCamera] = useState(null);
  const [dioramaStatus, setDioramaStatus] = useState('');
  const [dioramaBusy, setDioramaBusy] = useState(false);
  const [dioramaRecheck, setDioramaRecheck] = useState(null);
  // the last hand edit of a diorama (what was done, the check results before it) and its re-check note
  const dioramaEditRef = useRef(null);
  // (2026-12-07, docs chapter 63) the last click on a piece: the piece, the spot and the view's direction
  const dioramaPickRef = useRef(null);
  const dioramaSerialRef = useRef(0);
  const [dioramaEditNote, setDioramaEditNote] = useState(null);
  // (2026-12-09, docs chapter 67) the model shelf (kept in IndexedDB) and whether the generator uses it
  const [shelfItems, setShelfItems] = useState([]);
  const [shelfUse, setShelfUseState] = useState(readShelfUse);
  // (2026-12-09, docs chapter 70) how many prints of the stages made before are kept (core/stageMemory.js)
  const setShelfUse = v => { setShelfUseState(v); writeShelfUse(v); };
  const refreshShelf = React.useCallback(() => listShelf().then(setShelfItems).catch(() => {}), []);
  React.useEffect(() => { seedSamples().catch(() => {}).finally(refreshShelf); }, [refreshShelf]);
  const shelfLine = countsLine(shelfItems.reduce((a, i) => ({ ...a, [i.tag]: (a[i.tag] || 0) + 1 }), {}));
  // (2026-11-27) model or picture files an opened stage names but the app does not carry (core/missingAssets.js)
  const [missingAssetCount, setMissingAssetCount] = useState(0);
  React.useEffect(() => { const on = e => setMissingAssetCount(e.detail.count); window.addEventListener(MISSING_ASSET_EVENT, on); return () => window.removeEventListener(MISSING_ASSET_EVENT, on); }, []);
  const [dioramaReportOpen, setDioramaReportOpen] = useState(true);
  const [sightState, setSightState] = useState(null); // { objects, result, visible }
  const dioramaControllerRef = useRef(null);
  const [designRationale, setDesignRationale] = useState(initialWorkspace?.project.metadata.design_rationale || {

    overall_intent: "ここにAIの設計意図（Design Intent）が表示されます。",

    key_decisions: [],

    tradeoffs: []

  });



  const [aiReview, setAiReview] = useState(initialWorkspace?.project.aiReview || null);



  const [, setImageFile] = useState(null);




  const [logs, setLogs] = useState(initialWorkspace?.project.logs || createEmptyLogs());
  // (2026-11-23, docs chapter 47) every request actually sent to the AI (blueprint, review, visual check), apart from the
  // generation count (which also counts local readings and presses that reuse the AI's reading)
  const countAiCall = () => setLogs(prev => ({ ...prev, aiCallCount: (prev.aiCallCount || 0) + 1 }));

  const projectSnapshot = useMemo(() => ({
    metadata: { game_mode: generationMode, theme: stageTheme, generator: aiMode, design_rationale: designRationale, ...(naturePlan ? { nature_plan: naturePlan } : {}),
      ...(galleryOrigin ? { galleryOrigin } : {}) },
    objects, logs, aiReview,
  }), [generationMode, stageTheme, aiMode, designRationale, naturePlan, galleryOrigin, objects, logs, aiReview]);
  const editorSnapshot = useMemo(() => ({ inputText, dummyPos, showDummy, isPartialEdit }), [inputText, dummyPos, showDummy, isPartialEdit]);
  const autosave = useAutosave({
    documentId, project: projectSnapshot, editor: editorSnapshot,
    enabled: playOnly.autosave && (hasOpenedProject || objects.length > 0 || inputText.trim().length > 0 || stageTheme.trim().length > 0 || history.length > 1 || logs.participantId !== 'User_01'),
    initialSavedAt: initialWorkspace?.savedAt,
  });
  const autosaveRef = useRef(autosave);
  autosaveRef.current = autosave;
  const recovery = useMemo(() => isEditorStarted ? null : readDrafts(), [isEditorStarted]);

  const objectsRef = useRef(objects);

  objectsRef.current = objects;

  const historyRef = useRef(history);

  historyRef.current = history;

  const historyStepRef = useRef(historyStep); historyStepRef.current = historyStep;

  const selectedIdsRef = useRef(selectedIds); selectedIdsRef.current = selectedIds;



  const groupRef = useRef();

  const fileInputRef = useRef();




  const collisionInspection = useMemo(() => inspectCollisions(objects), [objects]);
  const collisions = collisionInspection.count;

  const evaluation = useMemo(() => calculateRank(objects, collisions), [objects, collisions]);
  const navigation = useMemo(() => analyzeWalkability(objects, { skipTraversal: !!designRationale?.spatial_design?.plan }), [objects, designRationale?.spatial_design?.plan]);

  const avgGenerationTime = useMemo(() => logs.generationTimes.length > 0 ? (logs.generationTimes.reduce((a, b) => a + b, 0) / logs.generationTimes.length).toFixed(2) : 0, [logs.generationTimes]);



  const handleUndo = useCallback(() => {
    if (historyStep > 0) { dioramaEditRef.current = { action: '元に戻しました' }; setHistoryStep(historyStep - 1); setObjects(history[historyStep - 1]); setSelectedIds([]); setLogs(prev => ({ ...prev, undoCount: prev.undoCount + 1 })); }
  }, [history, historyStep]);
  const handleRedo = useCallback(() => {
    if (historyStep < history.length - 1) { dioramaEditRef.current = { action: 'やり直しました' }; setHistoryStep(historyStep + 1); setObjects(history[historyStep + 1]); setSelectedIds([]); setLogs(prev => ({ ...prev, redoCount: prev.redoCount + 1 })); }
  }, [history, historyStep]);

  React.useEffect(() => {

    const handleKeyDown = (e) => {
      if (showGuideRef.current || showGalleryRef.current) return;

      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {

        return;

      }



      const isCtrl = e.ctrlKey || e.metaKey;



      if (isCtrl && e.key.toLowerCase() === 'z') {

        e.preventDefault();

        if (e.shiftKey) {

          handleRedo();

        } else {

          handleUndo();

        }

      }

      else if (isCtrl && e.key.toLowerCase() === 'y') {

        e.preventDefault();

        handleRedo();

      }

    };



    window.addEventListener('keydown', handleKeyDown);

    return () => {

      window.removeEventListener('keydown', handleKeyDown);



    };

  }, [handleUndo, handleRedo]);



  const updateObjectsWithHistory = (newObjects, isLogEdit = true) => {

    const edit = appendEditHistory(historyRef.current, historyStepRef.current, newObjects);
    if (!edit) return;
    const newHistory = edit.history;
    historyRef.current = newHistory;
    historyStepRef.current = edit.step;



    setHistory(newHistory);

    setHistoryStep(newHistory.length - 1);

    setObjects(newObjects);

    if (isLogEdit) setLogs(prev => ({ ...prev, manualEditCount: prev.manualEditCount + 1 }));

  };





  const getObjIndex = (id) => objects.findIndex(o => o.id === id);

  const [spatialRecheck, setSpatialRecheck] = useState(null);
  const [isSpatialChecking, setIsSpatialChecking] = useState(false);
  const spatialCheckController = useRef(null);
  React.useEffect(() => () => spatialCheckController.current?.abort(), []);
  React.useEffect(() => {
    spatialCheckController.current?.abort();
  }, [objects, designRationale]);
  const [routeDisplay, setRouteDisplay] = useState({ enabled: false, selected: null });
  const handleRouteDisplay = selected => {
    if (spatialRecheck?.objects !== objects || isLoading || isPlaying) return;
    setRouteDisplay({ enabled: true, selected });
    setSelectedIds([]);
    setCoverState(null);
    setViewRequest(previous => ({ kind: 'overview', revision: previous.revision + 1 }));
  };
  const handleSpatialRecheck = async () => {
    const design = designRationale?.spatial_design;
    if (!design?.plan || isLoading || isPlaying || spatialCheckController.current || isSpatialChecking) return;
    setRouteDisplay({ enabled: false, selected: null });
    setIsSpatialChecking(true);
    const checkedObjects = objects;
    const controller = new AbortController(); spatialCheckController.current = controller;
    try {
      const report = await runSpatialCheckAsync(checkedObjects, design, { signal: controller.signal });
      if (controller.signal.aborted || objectsRef.current !== checkedObjects) return;
      setSpatialRecheck({ objects: checkedObjects, plan: design.plan, report });
    } catch (error) {
      if (controller.signal.aborted) return;
      setSpatialRecheck({ objects: checkedObjects, plan: design.plan, report: { passed: false, issues: [`再確認できませんでした。${error.message}`], checks: [] } });
    } finally {
      if (spatialCheckController.current === controller) { spatialCheckController.current = null; setIsSpatialChecking(false); }
    }
  };
  const handleSpatialProblem = location => {
    const plan = designRationale?.spatial_design?.plan;
    if (!plan || spatialRecheck?.objects !== objects || isPlaying || isLoading) return;
    const object = objects.find(o => o.id === location.objectId);
    setSelectedIds(object ? [object.id] : []);
    setViewRequest(previous => ({ kind: 'problem', revision: previous.revision + 1, plan, location, checkedObjects: objects }));
  };
  const handleTerrainJoinRepair = async () => {
    const design = designRationale?.spatial_design;
    if (!design?.plan || spatialRecheck?.objects !== objects || isLoading || isPlaying || spatialCheckController.current || isSpatialChecking) return;
    const source = objects;
    const controller = new AbortController(); spatialCheckController.current = controller;
    setIsSpatialChecking(true);
    setRouteDisplay({ enabled: false, selected: null });
    try {
      const result = await runSpatialCheckAsync(source, design, { task: 'repair', signal: controller.signal });
      if (controller.signal.aborted || objectsRef.current !== source) return;
      if (result.status !== 'repaired') {
        setGenerationStatus('接続口の幅の調整だけでは指定条件を満たせませんでした。問題の場所を確認してください。');
        return;
      }
      updateObjectsWithHistory(result.objects);
      setSpatialRecheck({ objects: result.objects, plan: design.plan, report: result.report });
      setCoverState(null);
      setSelectedIds([]);
      setGenerationStatus(`${result.changedIds.length}か所の広場の接続口を直しました。往復歩行・高低差・指定された視線を再確認済みです。Undoで戻せます。`);
    } catch (error) {
      if (controller.signal.aborted) return;
      setGenerationStatus(`接続口を修正できませんでした。${error.message}`);
    } finally {
      if (spatialCheckController.current === controller) { spatialCheckController.current = null; setIsSpatialChecking(false); }
    }
  };
  const [coverState, setCoverState] = useState(null);
  const [coverSearching, setCoverSearching] = useState(false);
  const coverController = useRef(null);
  // 階段でつなぐ（手動）: AIのconnectionsと同じ配置処理で配置案を作り、確認してから確定する。
  const [connectionPreview, setConnectionPreview] = useState(null);
  const connectionSignature = useMemo(() => connectionPreview ? sceneSignature(objects) : '', [connectionPreview, objects]);
  const connectionRoadEnds = () => roadEndsOf(designRationale?.terrain_compilation);
  const handleConnectionPreview = spec => {
    if (isLoading || isPlaying) return;
    const plan = planConnection(objects, spec, { allowFallback: false, roadEnds: connectionRoadEnds(), roadPaths: roadPathsOf(designRationale?.terrain_compilation) });
    setConnectionPreview({ signature: sceneSignature(objects), spec, plan });
  };
  const handleConnectionConfirm = () => {
    const preview = connectionPreview;
    if (!preview || preview.signature !== sceneSignature(objects) || !preview.plan?.ok || !preview.plan.passed || isLoading || isPlaying) return;
    const built = applyConnection(objects, preview.spec, { normalize: validateObjects, allowFallback: false, roadEnds: connectionRoadEnds(), id: preview.plan.connectionId });
    if (!built.applied) { setConnectionPreview({ ...preview, plan: built.plan }); return; }
    updateObjectsWithHistory(built.objects);
    setSelectedIds(built.plan.parts.map(p => p.id));
    setConnectionPreview(null);
    setGenerationStatus(`階段をつなぎました（${built.plan.summary.fromId}→${built.plan.summary.toId}、${built.plan.summary.shape === 'switchback' ? '折り返し' : 'まっすぐ'}・${built.plan.summary.steps}段）。選択・移動・XYZ編集ができます。Undoで戻せます。`);
  };
  const handleConnectionRemove = id => {
    if (isLoading || isPlaying) return;
    updateObjectsWithHistory(removeConnection(objects, id));
    setSelectedIds([]);
  };
  const handleCoverSearch = async target => {
    const design = designRationale?.spatial_design;
    if (!design || coverSearching || isLoading || isPlaying || spatialRecheck?.objects !== objects) return;
    const source = objects, controller = new AbortController();
    coverController.current = controller;
    setCoverSearching(true); setCoverState(null);
    try {
      const result = await proposeSpatialCover(source, design, target, { signal: controller.signal });
      setCoverState({ objects: source, plan: design.plan, target, result });
      if (result.candidate && objectsRef.current === source) handleSpatialProblem(target);
    } catch (error) {
      setCoverState({ objects: source, plan: design.plan, error: controller.signal.aborted ? '案の探索を中止しました。' : error.message });
    } finally { coverController.current = null; setCoverSearching(false); }
  };
  const handleCoverAdopt = async () => {
    if (coverState?.objects !== objects || coverState?.plan !== designRationale?.spatial_design?.plan || !coverState?.result?.candidate || isPlaying || isLoading || isSpatialChecking || spatialCheckController.current) return;
    const source = objects, design = designRationale.spatial_design;
    const next = validateObjects([...source, coverState.result.candidate]);
    const controller = new AbortController(); spatialCheckController.current = controller;
    setIsSpatialChecking(true);
    try {
      const report = await runSpatialCheckAsync(next, design, { signal: controller.signal });
      if (controller.signal.aborted || objectsRef.current !== source) return;
      if (!report.passed) { setGenerationStatus('現在の通路や指定条件を保てないため、遮蔽物の追加を見送りました。'); return; }
      updateObjectsWithHistory(next);
      setCoverState(null); setSpatialRecheck({ objects: next, plan: design.plan, report });
      setViewRequest(previous => ({ kind: 'overview', revision: previous.revision + 1 }));
      setGenerationStatus('遮蔽物を追加しました。通路と指定条件を再確認済みです。Undoで戻せます。');
    } catch (error) {
      if (!controller.signal.aborted) setGenerationStatus(`遮蔽物を追加できませんでした。${error.message}`);
    } finally {
      if (spatialCheckController.current === controller) { spatialCheckController.current = null; setIsSpatialChecking(false); }
    }
  };



  const handleTransformEnd = (id, newTransform) => {

    const currentObjects = objectsRef.current;

    const currentSelectedIds = selectedIdsRef.current;



    const targetObj = currentObjects.find(o => o.id === id);

    if (!targetObj) return;



    // ★ 追加：AIの初期データには rot が無いので、[0,0,0] を補完する安全対策

    const baseRot = targetObj.rot || [0, 0, 0];

    const newRot = newTransform.rot || [0, 0, 0];



    const dx = newTransform.pos[0] - targetObj.pos[0];

    const dy = newTransform.pos[1] - targetObj.pos[1];

    const dz = newTransform.pos[2] - targetObj.pos[2];



    const drx = newRot[0] - baseRot[0];

    const dry = newRot[1] - baseRot[1];

    const drz = newRot[2] - baseRot[2];



    const sx = targetObj.size[0] !== 0 ? newTransform.size[0] / targetObj.size[0] : 1;

    const sy = targetObj.size[1] !== 0 ? newTransform.size[1] / targetObj.size[1] : 1;

    const sz = targetObj.size[2] !== 0 ? newTransform.size[2] / targetObj.size[2] : 1;



    const newObjs = currentObjects.map(obj => {

      if (obj.id === id) {

        return { ...obj, ...newTransform, rot: newRot, ...(obj.role === 'prop' ? { modelGrounding: undefined } : {}) }; // 手動で動かした小物は机上の支持を解除

      }

      else if (currentSelectedIds.includes(obj.id)) {

        const objRot = obj.rot || [0, 0, 0]; // ★ ここでも安全対策

        return {

          ...obj,
          ...(obj.role === 'prop' ? { modelGrounding: undefined } : {}),

          pos: [

            parseFloat((obj.pos[0] + dx).toFixed(2)),

            parseFloat((obj.pos[1] + dy).toFixed(2)),

            parseFloat((obj.pos[2] + dz).toFixed(2))

          ],

          rot: [

            parseFloat((objRot[0] + drx).toFixed(2)),

            parseFloat((objRot[1] + dry).toFixed(2)),

            parseFloat((objRot[2] + drz).toFixed(2))

          ],

          size: [

            parseFloat(Math.max(obj.size[0] * sx, obj.modelDimensions ? .001 : .1).toFixed(obj.modelDimensions ? 3 : 2)),

            parseFloat(Math.max(obj.size[1] * sy, obj.modelDimensions ? .001 : .1).toFixed(obj.modelDimensions ? 3 : 2)),

            parseFloat(Math.max(obj.size[2] * sz, obj.modelDimensions ? .001 : .1).toFixed(obj.modelDimensions ? 3 : 2))

          ]

        };

      }

      return obj;

    });



    updateObjectsWithHistory(newObjs, true);

  };



  const handleRemove = () => {

    if (selectedIds.length === 0) return;

    updateObjectsWithHistory(objects.filter(o => !selectedIds.includes(o.id)), true);

    setSelectedIds([]);

  };



  const handleDuplicate = () => {

    if (selectedIds.length === 0) return; const activeId = selectedIds[selectedIds.length - 1]; const idx = getObjIndex(activeId); if(idx === -1) return;

    const newObj = structuredClone(objects[idx]); newObj.id = crypto.randomUUID(); newObj.name = newObj.name + "_copy"; newObj.pos[0] += 1; newObj.pos[2] += 1;

    updateObjectsWithHistory([...objects, newObj], true); setSelectedIds([newObj.id]);

  };



  const handleNumericChangeDirect = (key, axis, value) => {

    if (selectedIds.length === 0) return;

    const idx = getObjIndex(selectedIds[selectedIds.length - 1]);

    if(idx === -1) return;



    const newObjs = structuredClone(objects);

    const oldVal = newObjs[idx][key][axis];

    const newVal = parseFloat(value) || 0;



    newObjs[idx][key][axis] = newVal;
    if (key === 'pos' && newObjs[idx].role === 'prop') delete newObjs[idx].modelGrounding;



    if (key === 'size' && axis === 1) {

      const diff = newVal - oldVal;

      newObjs[idx].pos[1] += diff / 2;

    }



    setObjects(newObjs);

  };



  const handleStringChangeDirect = (key, value) => {

    if (selectedIds.length === 0) return;

    const idx = getObjIndex(selectedIds[selectedIds.length - 1]);

    if(idx === -1) return;



    const newObjs = structuredClone(objects);

    newObjs[idx][key] = value;
    if (key === 'variant' && newObjs[idx].role === 'prop') newObjs[idx] = selectNativePropModel(newObjs[idx], value);



    if (key === 'role' && SEMANTIC_PREFABS[value]) {
      if (value !== 'building') delete newObjs[idx].buildingPlacement;
      if (!TERRAIN_MODEL_ROLES.includes(value)) delete newObjs[idx].modelGrounding;
      if (value !== 'landform') delete newObjs[idx].terrainProfile;
      if (value !== 'water') delete newObjs[idx].riverProfile;

      newObjs[idx].color = SEMANTIC_PREFABS[value].color;



      const maxVariants = SEMANTIC_PREFABS[value].variants || 1;

      if ((newObjs[idx].variant || 1) > maxVariants) {

        newObjs[idx].variant = 1;

      }

    }



    updateObjectsWithHistory(key === 'terrainProfile' ? regroundTerrainObjects(newObjs, objects[idx], newObjs[idx], SEMANTIC_PREFABS) : newObjs, true);

  };



  const handleModelColorCountDetected = useCallback((id, count) => {

    const currentObjects = objectsRef.current;

    const idx = currentObjects.findIndex(o => o.id === id);

    if (idx === -1) return;



    if (currentObjects[idx].detectedColorCount === count) return;



    // Metadata discovery must not rebuild every terrain mesh for each model.
    const newObjs = [...currentObjects];
    newObjs[idx] = { ...currentObjects[idx], detectedColorCount: count };

    setObjects(newObjs);

  }, []);

  const handleCustomModelUpload = (id, file) => {
    const workspaceId = documentId;
    const reader = new FileReader();
    reader.onload = () => {
      if (activeWorkspaceRef.current !== workspaceId) return;
      const current = objectsRef.current;
      if (!current.some(object => object.id === id)) return;
      updateObjectsWithHistory(current.map(object => object.id === id ? { ...object, customModelUrl: reader.result, modelDimensions: undefined } : object));
    };
    reader.onerror = () => alert('モデルを読み込めませんでした。');
    // Embedded bytes survive reload and JSON export, unlike a temporary blob URL.
    reader.readAsDataURL(file);
  };



  const handleCommit = () => { if (selectedIds.length > 0) updateObjectsWithHistory(structuredClone(objects), true); };



  const handleClear = () => {

    if(window.confirm("更地にしますか？")) {

      updateObjectsWithHistory([], false);

      setSelectedIds([]);

      setIsPartialEdit(false);

      setImageFile(null);


      setDesignRationale({

        overall_intent: "更地にされました。",

        key_decisions: [],

        tradeoffs: []

      });

      setAiReview(null);



      setStageTheme(""); // テーマ欄を空っぽにする

      setInputText("");  // ついでにプロンプト入力欄も空っぽにしておく



      setLogs({ participantId: logs.participantId, aiGenerateCount: 0, aiCallCount: 0, manualEditCount: 0, undoCount: 0, redoCount: 0, generationTimes: [], promptHistory: [] });

    }

  };



  // (2026-12-13, ch.78) the project file the 保存 button writes; the cloud save sends the same object
  const buildProjectFile = () => {

    const finalData = {

      metadata: {

        game_mode: generationMode,

        theme: stageTheme || "none",

        generator: aiMode,

        edited_by_human: logs.manualEditCount > 0,

        quality_rating: aiReview ? aiReview.score : null,

        design_rationale: designRationale,
        ...(naturePlan ? { nature_plan: naturePlan } : {}),
        // (2026-12-22) the gallery work this was tried from (publishableProject leaves it out of the gallery copy)
        ...(galleryOrigin ? { galleryOrigin } : {})

      },

      analysis: {

        path_exists: false,

        path_length: 0,

        cover_density: 0,

        sightline_score: 0

      },

      objects: objects,

      logs: logs,

      aiReview: aiReview

    };

    // (2026-12-09, docs chapter 67) an own model drawn many times is written once (core/modelData.js)
    return packProject(finalData);
  };

  const handleSaveProject = () => {

    const dataStr = JSON.stringify(buildProjectFile(), null, 2);

    const blob = new Blob([dataStr], { type: 'application/json' });

    const link = document.createElement('a');

    link.href = URL.createObjectURL(blob);



    const suffix = logs.manualEditCount > 0 ? "_final" : "_raw";

    link.download = `${logs.participantId}_${generationMode}${suffix}.json`;

    link.click();
    autosave.markExported();
    autosave.flush();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);

  };



  const canLeaveWorkspace = () => {
    if (autosave.flush() || !autosave.hasUnsavedChanges) return true;
    alert('自動保存できませんでした。今の作業を「保存」でJSONファイルに残してから、別のステージを開いてください。');
    return false;
  };

  // returns the objects the editor now holds (its first history entry)
  const applyWorkspace = (workspace) => {
    const { objects: restoredObjects } = validateProjectImport(workspace.project, SEMANTIC_PREFABS, MODE_CONFIG);
    sampleControllerRef.current?.abort(); sampleControllerRef.current = null; setSampleJob(null);
    handleCancelGeneration();
    setIsPlaying(false);
    setIsLocked(false);
    setPlayProgress(null);
    setViewRequest(previous => ({ kind: 'overview', revision: previous.revision + 1 }));
    setDocumentId(workspace.id || crypto.randomUUID());
    setGalleryOrigin(galleryOriginAfter('open', null, { metadata: workspace.project.metadata })); // (2026-12-22) the link that work kept, if any
    setHasOpenedProject(true);
    setObjects(restoredObjects);
    setHistory([restoredObjects]);
    setHistoryStep(0);
    setSelectedIds([]);
    setIsDummySelected(false);
    setLogs(workspace.project.logs || createEmptyLogs());
    setGenerationMode(workspace.project.metadata?.game_mode || 'free');
    setStageTheme(workspace.project.metadata?.theme === 'none' ? '' : workspace.project.metadata?.theme || '');
    setDesignRationale(workspace.project.metadata?.design_rationale || workspace.project.designRationale || { overall_intent: '設計理由なし', key_decisions: [], tradeoffs: [] });
    setAiReview(workspace.project.aiReview || null);
    setInputText(workspace.editor?.inputText || '');
    setDummyPos(workspace.editor?.dummyPos || resolvePlayStart(restoredObjects,createSpatialWorld(restoredObjects),[0,0,0]));
    setShowDummy(workspace.editor?.showDummy ?? true);
    setIsPartialEdit(workspace.editor?.isPartialEdit ?? true);
    setAssemblyType('direct');
    const restoredPlan = workspace.project.metadata?.nature_plan ? canonicalNaturePlan(workspace.project.metadata.nature_plan) : null;
    setNaturePlan(restoredPlan);
    setImageFile(null);
    setGenerationStatus('');
    setIsEditorStarted(true);
    return restoredObjects;
  };

  const handleRestoreDraft = (draft) => {
    if (canLeaveWorkspace()) applyWorkspace(validateDraft(draft));
  };

  // Replaces the workspace with a project object (a JSON file or a stage saved to the account). Throws when the
  // project is not valid; returns false when the current work could not be kept first, else the objects now held
  // (the history entry a cloud link keeps). `id` = the new documentId.
  const openProjectData = (project, { id } = {}) => {
    const { objects: importedObjects, unknownRoles } = validateProjectImport(project, SEMANTIC_PREFABS, MODE_CONFIG);
    // Preserve edits made while the file was being read before replacing the scene.
    if (!autosaveRef.current.flush() && autosaveRef.current.hasUnsavedChanges) {
      alert('自動保存できませんでした。今の作業をJSONファイルに保存してから開き直してください。');
      return false;
    }
    const entry = applyWorkspace({ id, project: { ...project, objects: importedObjects, logs: project.logs || { ...createEmptyLogs(), participantId: logs.participantId, aiGenerateCount: 1 } } });
    if (unknownRoles.length) alert('未定義のroleをwallに置き換えました: ' + unknownRoles.join(', '));
    return entry;
  };

  const handleLoadProject = (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || !canLeaveWorkspace()) return;
    const reader = new FileReader();
    reader.onload = ({ target }) => {
      try {
        openProjectData(JSON.parse(target.result));
      } catch (error) { alert('読込失敗: ' + error.message); }
    };
    reader.onerror = () => alert('ファイルを読み込めませんでした。');
    reader.readAsText(file);
  };

  // (2026-12-13, ch.78) 「サーバーに保存」: overwrites the stage this work is linked to, otherwise (or asNew) makes a new
  // one. A newer copy on the server (409) is overwritten only after asking. Returns { ok } or { ok:false, code }.
  const saveToCloud = async (title, asNew) => {
    const savedDocument = documentId, userId = account?.user?.id, entry = historyRef.current[historyStepRef.current];
    const target = asNew ? null : cloudSaveTarget(cloudLink, savedDocument, userId);
    let result = await stageCloud.save({ id: target?.stageId, title, base: target?.updatedAt, project: buildProjectFile() });
    if (!result.ok && result.code === 'newer_on_server' && target) {
      if (!window.confirm(messageFor('newer_on_server'))) return { ok: false, code: 'cancelled' };
      result = await stageCloud.save({ id: target.stageId, title, base: 'force', project: buildProjectFile() });
    }
    if (!result.ok && result.code === 'not_found' && target) setCloudLink(null); // deleted elsewhere: the next save makes a new one
    if (result.ok) setCloudLink({ documentId: savedDocument, stageId: result.stage.id, title: result.stage.title, updatedAt: result.stage.updatedAt, userId, entry });
    return result;
  };

  // (2026-12-13, ch.78) opens a stage saved to the account, from the editor's list or the top page.
  // Nothing in the workspace changes unless the stage was read and checked.
  const openCloudStage = async (stage) => {
    if (!canLeaveWorkspace()) return { ok: false, code: 'cancelled' };
    const result = await stageCloud.open(stage.id);
    if (!result.ok) return result;
    const prepared = prepareCloudOpen(result.project);
    if (!prepared.ok) return prepared;
    const id = crypto.randomUUID();
    let entry;
    try {
      entry = openProjectData(prepared.project, { id });
      if (!entry) return { ok: false, code: 'cancelled' };
    } catch { return { ok: false, code: 'bad_stage' }; }
    setCloudLink({ documentId: id, stageId: stage.id, title: result.title || stage.title, updatedAt: result.updatedAt ?? stage.updatedAt, userId: account?.user?.id, entry });
    setShowCloudList(false);
    setIsEditorStarted(true);
    return { ok: true };
  };

  // a renamed linked stage keeps the new name on the next save; a deleted one unlinks (the next save makes a new one)
  const renamedCloudStage = (id, title) => setCloudLink(link => (link?.stageId === id ? { ...link, title } : link));
  const deletedCloudStage = id => setCloudLink(link => (link?.stageId === id ? null : link));

  // the save window keeps the overwrite / new choice made when it opened (its heading must not flip after saving)
  const cloudActions = account?.status === 'signed_in' ? {
    save: asNew => { setIsPlaying(false); setCloudSave({ asNew, target: asNew ? null : cloudSaveTarget(cloudLink, documentId, account?.user?.id) }); },
    openList: () => { setIsPlaying(false); setShowCloudList(true); },
  } : undefined;

  const handleDownloadCSV = () => {

    const aiScore = aiReview ? aiReview.score : "N/A";

    const csvRows = [ ["Participant ID", "Object Count", "Generate Count", "AI Calls", "Manual Edit", "Avg Gen Time (s)", "Collisions", "Collision Rank", "AI Review Score", "Last Prompt", "Floor Levels", "Walking Check Status", "Reachable Routes", "Unconfirmed Routes"], [logs.participantId, objects.length, logs.aiGenerateCount, logs.aiCallCount || 0, logs.manualEditCount, avgGenerationTime, collisions, evaluation.rank, aiScore, `"${logs.promptHistory.length > 0 ? logs.promptHistory[logs.promptHistory.length - 1] : "None"}"`, navigation.levels, navigation.status, navigation.reachable.length, navigation.unreachable.length] ];

    const bom = new Uint8Array([0xEF, 0xBB, 0xBF]); const csvContent = csvRows.map(e => e.join(",")).join("\n"); const blob = new Blob([bom, csvContent], { type: 'text/csv;charset=utf-8;' }); const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `${logs.participantId}_data.csv`; link.click();

  };



  const handleDownloadGLB = async () => {
    if (exportInProgress.current) return;
    if (loadingModels) { setExportStatus('モデルの読み込みが終わってから、もう一度出力してください。'); return; }
    exportInProgress.current = true; setIsExporting(true); setExportStatus('3Dモデルを書き出しています…');
    // (2026-12-04, docs chapter 61 stage 6) a copy usually takes 1-2 s; when it takes longer (another heavy task running)
    // the status says so
    const slowNote = setTimeout(() => setExportStatus('3Dモデルを書き出しています…（いつもより時間がかかっています。ほかの重い作業が動いている時は遅くなります）'), 3000);
    setSelectedIds([]);
    // (2026-12-04, docs chapter 61) every floor and the roof go into the file, whatever 「見る階」 shows
    if (floorView) { setFloorView(0); await new Promise(resolve => setTimeout(resolve, 600)); }
    try {
      // Let selection outlines disappear, then export a stable scene snapshot.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (!groupRef.current || !objects.length) throw new Error('書き出すステージがありません。');
      // (2026-12-04, docs chapter 61 stage 6) how long each step takes (window.__lastGlbTimes), to see why a copy takes 2 s or 9 s
      const tm = { t0: performance.now() };
      groupRef.current.updateWorldMatrix(true, true);
      const snapshot = groupRef.current.clone(true);
      tm.clone = performance.now();
      // (2026-12-01, docs chapter 58) the ground cover only when asked (その他の操作 > GLB出力 > 足元の草も入れる)
      if (!glbCover) { const cover = []; snapshot.traverse(o => { if (o.userData?.groundCover) cover.push(o); }); for (const o of cover) o.removeFromParent(); }
      // (2026-12-01, docs chapter 59) an indoor stage's ceiling goes in as one node named 天井 (with the hanging lights);
      // the lit squares it replaces stay out, so nothing floats when the node is hidden
      { const drop = []; snapshot.traverse(o => { if (o.userData?.indoorCeiling) o.visible = true; if (o.userData?.roomLight) drop.push(o); }); if (ceilingPlan) for (const o of drop) o.removeFromParent(); }
      // (2026-12-04, docs chapter 61 stage 3) a building's floors and its roof as named nodes (1階, 2階 …, 屋根): hide one
      // in another program to see in from above
      {
        const byStorey = new Map(); const roof = [];
        snapshot.traverse(o => { if (o.userData?.roof) roof.push(o); else if (Number.isInteger(o.userData?.storey)) { if (!byStorey.has(o.userData.storey)) byStorey.set(o.userData.storey, []); byStorey.get(o.userData.storey).push(o); } });
        const THREE = await import('three');
        const gather = (name, list) => { if (!list.length) return; const g = new THREE.Group(); g.name = name; list[0].parent.add(g); for (const o of list) g.attach(o); };
        // (2026-12-09, docs chapter 69) 地下1階, 地下2階 under the ground, 屋上 for the roof deck
        for (const [f, list] of [...byStorey].sort((a, b) => a[0] - b[0])) gather(list.some(o => o.userData?.deck) ? '屋上' : f < 0 ? `地下${-f}階` : `${f + 1}階`, list);
        gather('屋根', roof);
      }
      // (2026-11-23, docs chapter 47) shared vertices, 8-bit colours, no texture coordinates without a texture
      const { optimizeSceneForExport } = await import('./core/glbOptimize.js');
      tm.prep = performance.now();
      optimizeSceneForExport(snapshot);
      // (2026-12-22) the test-play collision as plain boxes in one node 当たり判定 (core/glbColliders.js; moving parts left out)
      const { addColliderGroup } = await import('./core/glbColliders.js');
      addColliderGroup(snapshot, objects);
      // (2026-12-19) lifts, spinning bars, pistons and folding platforms keep moving in Blender / Unity (core/glbMotion.js)
      const { stageMotionClip } = await import('./core/glbMotion.js');
      const { clip: motionClip } = stageMotionClip(snapshot);
      tm.optimize = performance.now();
      const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
      const written = await new GLTFExporter().parseAsync(snapshot, { binary: true, animations: motionClip ? [motionClip] : [] });
      tm.parse = performance.now();
      // (ch.58) one copy of each picture and model the pieces share (core/glbDedupe.js)
      const { dedupeGlb } = await import('./core/glbDedupe.js');
      const { glb: result, saved } = dedupeGlb(written);
      tm.dedupe = performance.now();
      if (typeof window !== 'undefined') { window.__lastGlbBytes = result.byteLength; window.__lastGlbSaved = saved; window.__lastGlbTimes = { clone: Math.round(tm.clone - tm.t0), prep: Math.round(tm.prep - tm.clone), optimize: Math.round(tm.optimize - tm.prep), parse: Math.round(tm.parse - tm.optimize), dedupe: Math.round(tm.dedupe - tm.parse) }; }
      const url = URL.createObjectURL(new Blob([result], { type: 'model/gltf-binary' }));
      const link = document.createElement('a'); link.href = url; link.download = `${logs.participantId}_stage.glb`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportStatus('GLBファイルを作成しました。編集を再開するためのJSONも「保存」で残してください。');
    } catch (error) {
      setExportStatus(`3D出力できませんでした。${error.message || 'モデルの読み込み後、もう一度お試しください。'}`);
    } finally { clearTimeout(slowNote); exportInProgress.current = false; setIsExporting(false); }
  };






  const handleAIEvaluation = async () => {

    if (objects.length === 0) return alert("評価するオブジェクトがありません。");

    // (2026-12-14, ch.79) no own key: through the proxy when signed in (one call, the server asks 3.5 then 3.1, no retry
    // loop here), else the person is told how to score; AI settings on 「ローカル」 stay with the local AI server
    const reviewRoute = chooseAIRoute({ aiMode, apiKey: userApiKey.trim() || API_KEY, signedIn });
    if (aiMode === 'gemini' && reviewRoute === 'local') return alert('APIキーを入れるか、ログインしてください。');
    if (reviewRoute === 'proxy') {
      setIsEvaluating(true);
      try {
        const result = await aiProxy.ask({ kind: 'review', mode: generationMode, rationale: designRationale, scene: serializeSceneForAI(objects) });
        // (counted unless the server says it never asked Google, as readings are: requestReadingViaProxy)
        if (!PROXY_NOT_ASKED.includes(result.code)) countAiCall();
        if (result.usage) takeAIUsage(result.usage, result.via);
        // (2026-12-15, ch.80) why the registered key was not used ('limit' | 'invalid' | 'missing' | null)
        const ownKey = ownKeyOutcome(result, !!proxyUsage?.ownKey);
        let reviewData = null;
        if (result.ok) { try { reviewData = JSON.parse(result.text); } catch { reviewData = null; } }
        // the registered key was skipped and the owner's key answered (a counted call): said, with the calls left,
        // also when its answer could not be read
        const ownNote = result.ok ? ownKeyNote(ownKey, result.usage) : '';
        if (reviewData && typeof reviewData === 'object') {
          setAiReview(reviewData);
          if (ownNote) alert(ownNote);
        } else if (result.ok) {
          alert([reviewFailureNote('other', result.usage), ownNote].filter(Boolean).join('\n'));
        } else {
          const kind = blueprintFailure(Object.assign(new Error(result.code), { code: 'AI_PROXY', proxyCode: result.code }));
          noteProxyFailure({ code: 'AI_PROXY', proxyCode: result.code });
          alert(withOwnKeyFailNote(reviewFailureNote(kind, result.usage), ownKey));
        }
      } finally { setIsEvaluating(false); }
      return;
    }

    setIsEvaluating(true);



    let attempt = 0;

    const maxRetries = 3;

    let success = false;



    while (attempt < maxRetries && !success) {

      try {

        // (2026-12-14, ch.79) the prompt text lives in core/reviewPrompt.js (the server's prompt pack builds the same)
        const prompt = reviewPrompt({ mode: generationMode, rationaleJson: JSON.stringify(designRationale), sceneJson: serializeSceneForAI(objects) });



        let reviewData;



        if (aiMode === "gemini") {

          const activeApiKey = userApiKey.trim() || API_KEY;

          const genAI = new GoogleGenerativeAI(activeApiKey);


          const model = genAI.getGenerativeModel({ model: cloudModel, generationConfig: { ...generationThinking(cloudModel), temperature: 0.2, responseMimeType: "application/json", responseSchema: REVIEW_SCHEMA } });

          countAiCall();
          const result = await model.generateContent(prompt);

          reviewData = readGenerationJSON(result.response);



        } else {

          console.log("💻 ローカルAIで採点を実行中...");

          const response = await fetch(`${localAIUrl}/api/evaluate`, {

            method: "POST", headers: { "Content-Type": "application/json" },

            body: JSON.stringify({ prompt: prompt, mode: generationMode })

          });

          if (!response.ok) throw new Error("ローカルAIサーバーに接続できません。");

          reviewData = await response.json();

        }



        setAiReview(reviewData);

        success = true;



      } catch (error) {

        attempt++;

        console.warn(`AI評価エラー (${attempt}回目):`, explainAIError(error));



        if (shouldRetryAIError(error) && attempt < maxRetries) {

          console.log('AIサーバーが一時的に利用できません（503）。3秒後に自動で再試行します...');

          await new Promise(resolve => setTimeout(resolve, 3000));

        } else {
          alert(explainAIError(error));
          break;
        }

      }

    }

    setIsEvaluating(false);

  };



  // One sentence -> whole diorama stage (AI blueprint when available, local reading otherwise).
  // `blueprint` given: build with that AI reading again (switching type / world on the card) without asking the AI
  const handleDioramaGenerate = async ({ text, mode, themeId, variation, useAI, retryAI = false, layout = null, seed: fixedSeed, modules, mood, escape, blueprint: givenBlueprint = null, vary: givenVary, fromPanel = false, galleryTry = null }) => {
    if (dioramaBusy) return;
    if (objectsRef.current.length && !canLeaveWorkspace()) return;
    // (2026-12-22) a new build: the gallery original is kept for the build 「この1文で作ってみる」 started and for a plain
    // rebuild of the same sentence (a new seed, another type or world); another sentence forgets it
    setGalleryOrigin(current => galleryOriginAfter('generate', galleryTry, { current, text }));
    dioramaControllerRef.current?.abort();
    const controller = new AbortController();
    dioramaControllerRef.current = controller;
    setDioramaBusy(true);
    const started = Date.now();
    // (2026-12-14, ch.79) the own key as before, else the proxy when signed in (and not known to be used up / not ready)
    // (the sentence box's AI switch follows the usage it last showed, which may be from a day that is over: for the proxy
    // it is not trusted, and the usage is looked at again below)
    const panelProxy = fromPanel && chooseAIRoute({ aiMode, apiKey: userApiKey.trim() || API_KEY, signedIn }) === 'proxy';
    const aiRoute = chooseAIRoute({ aiMode, apiKey: userApiKey.trim() || API_KEY, signedIn, useAI: useAI || panelProxy, localReading: window.levelStudioDev?.localReading });
    const usageNow = await proxyUsageFor(aiRoute);
    const canReadAI = aiRoute === 'own' || (aiRoute === 'proxy' && proxyCanRead(usageNow));
    // the proxy's usage already says no (used up / not ready): built locally, and the notice says why
    const proxyBlocked = aiRoute === 'proxy' ? proxyBlockKind(usageNow) : null;
    // (2026-12-15, ch.80) the owner's key read it after the registered key was skipped: said in the notice that stays
    let ownNote = '';
    const readSentence = (sentence, signal) => aiRoute === 'proxy'
      ? requestReadingViaProxy({ proxy: aiProxy, kind: 'blueprint', text: sentence, mode, signal, onCall: countAiCall, onUsage: takeAIUsage, ownKeyExpected: !!usageNow?.ownKey, onOwnKey: (ownKey, usage) => { ownNote = ownKeyNote(ownKey, usage); } })
      : requestBlueprint({ aiMode, GoogleGenerativeAI: window.levelStudioDev?.aiFail ? failingAI(window.levelStudioDev.aiFail) : GoogleGenerativeAI, apiKey: userApiKey.trim() || API_KEY, model: cloudModel, text: sentence, mode, signal, temperature: window.levelStudioDev?.temperature, onCall: countAiCall });
    try {
      // (2026-11-18, docs chapter 43) a request that names several areas in order is built as one stage per area,
      // joined by bridges (join.js); a type or world chosen on the card, or a given AI reading, keeps it one stage
      const areas = !givenBlueprint && !layout && !themeId ? joinAreas(text, { mode }).areas : [text];
      if (areas.length > 1) {
        // a press keeps the areas' readings (no AI call); 「AIでもう一度読む」 reads them again
        // (2026-12-14, ch.79) unless the proxy said no last time (used up, not ready, signed out): a press asks again
        const sameAreas = aiMode === 'gemini' && variation && !retryAI && dioramaSession?.request?.text === text && dioramaSession.request.areas && !PROXY_STOP_KINDS.includes(dioramaSession.request.aiFailed);
        const blueprints = sameAreas ? (dioramaSession.request.blueprints || []) : [];
        let aiFailed = sameAreas ? dioramaSession.request.aiFailed || null : null, proxyError = null;
        if (proxyBlocked && !sameAreas) { aiFailed = proxyBlocked; proxyError = { code: 'AI_PROXY', usage: usageNow }; }
        if (canReadAI && !sameAreas) {
          for (let i = 0; i < areas.length; i++) {
            setDioramaStatus(`AIが${areas.length}つの場所の${i + 1}つ目「${areas[i]}」を読み取っています…`);
            try { blueprints[i] = await readSentence(areas[i], controller.signal); }
            catch (error) {
              if (controller.signal.aborted && dioramaControllerRef.current !== controller) return;
              blueprints[i] = null; noteProxyFailure(error);
              if (error?.code === 'AI_PROXY') proxyError = error;
              aiFailed = aiFailed === 'busy' || aiFailed === 'timeout' ? aiFailed : blueprintFailure(error);
              // (the proxy said no for every area: the rest are not asked)
              if (PROXY_STOP_KINDS.includes(blueprintFailure(error)) && error?.code === 'AI_PROXY') { aiFailed = blueprintFailure(error); break; }
            }
          }
        }
        setDioramaStatus(`${areas.length}つのステージを組み立て、橋でつないで歩けるか検査しています…`);
        await new Promise(resolve => setTimeout(resolve, 30));
        const previousSeed = dioramaSession?.request?.text === text ? dioramaSession.report.seed : null;
        const seed = editorSeed({ variation, previousSeed, fixedSeed, sentenceSeed: !!window.levelStudioDev?.sentenceSeed });
        // (2026-11-24, docs chapter 49) which press this is, so the areas' builds change with it (join.js)
        const vary = variation && dioramaSession?.request?.text === text ? (dioramaSession.request.vary || 0) + 1 : 0;
        const request = { text, mode, seed, areas, blueprints: areas.map((_, i) => blueprints[i] || null), ...(aiFailed ? { aiFailed } : {}), ...(vary ? { vary } : {}) };
        const joinStarted = Date.now();
        const result = generateJoined(request);
        window.__dioramaTimes = { joined: true, buildMs: Date.now() - joinStarted };
        if (result && !result.report.joined?.failed) { applyDioramaResult(result, request, text, started, controller, `${aiFailedNotice(aiFailed, proxyError, sameAreas)}${ownNote && `${ownNote}。`}`); return; }
      }
      let blueprint = aiMode === 'local' ? null : givenBlueprint || (!retryAI && reusableBlueprint(dioramaSession, { text, mode, variation })) || null;
      // (2026-11-24, docs chapter 48) after the AI failed on this sentence a press stays with the local reading
      const keepLocal = canReadAI && !blueprint && pressKeepsLocal(dioramaSession, { text, mode, variation, retryAI });
      let aiFailed = keepLocal ? dioramaSession.request.aiFailed : null, aiError = null, aiMs = 0;
      if (proxyBlocked && !blueprint) { aiFailed = proxyBlocked; aiError = { code: 'AI_PROXY', usage: usageNow }; }
      // tools can ask for the local reading (window.levelStudioDev.localReading) so their pictures do not depend on the AI
      if (canReadAI && !blueprint && !keepLocal) {
        setDioramaStatus(retryAI ? 'AIにもう一度、文章の読み取りを頼んでいます…' : 'AIが文章を読み取り、設計図（モード・世界観・雰囲気）を作っています…');
        const aiStarted = Date.now();
        try {
          blueprint = await readSentence(text, controller.signal);
        } catch (error) {
          if (controller.signal.aborted && dioramaControllerRef.current !== controller) return;
          aiFailed = blueprintFailure(error); aiError = error; noteProxyFailure(error);
          const proxyNote = failureNote(aiFailed, error?.usage);
          setDioramaStatus(aiFailed === 'busy' ? 'AIが混み合っているため、手元の読み取りで作ります…' : aiFailed === 'timeout' ? 'AIが答えなかったので、手元の読み取りで作ります…' : proxyNote ? `${proxyNote}…` : error?.code === 'AI_PROXY' ? 'AIの読み取りに失敗したため、手元の読み取りで作ります…' : `AIの読み取りに失敗したため、手元の読み取りで作ります（${explainAIError(error)}）`);
        }
        aiMs = Date.now() - aiStarted;
      }
      // (2026-12-07, docs chapter 62) a whole town or island takes longer (a big town about 10 s)
      setDioramaStatus(blueprint?.town?.whole || townWanted(text) ? '町・島をまるごと組み立て、全部のエリアと建物の中へ行けるか検査しています（大きな町は10秒ほどかかります）…' : '地形・ルート・仕掛けを組み立て、到達できるか検査しています…');
      await new Promise(resolve => setTimeout(resolve, 30));
      const previousSeed = dioramaSession?.request?.text === text ? dioramaSession.report.seed : null;
      // (2026-11-18, docs chapter 44) a first build gets a fresh seed (seeds.js): the same sentence makes another stage
      const seed = editorSeed({ variation, previousSeed, fixedSeed, sentenceSeed: !!window.levelStudioDev?.sentenceSeed });
      // (stage 6) which press of 「別の配置で作る」 this is: the plans step their layout choices by it (0 = the first build)
      // (a tool may give the press number with the seed: levelStudioDev.generateRequest)
      const vary = Number.isInteger(givenVary) ? givenVary : variation && dioramaSession?.request?.text === text ? (dioramaSession.request.vary || 0) + 1 : 0;
      // (2026-11-24, docs chapter 48) a press keeps at least what the first build kept of the request (same reading)
      const keepMet = vary && !retryAI && dioramaSession?.request?.text === text ? (dioramaSession.request.keepMet ?? fidelityScore(dioramaSession.report)) : undefined;
      // (and the first build's type: a climb asked for steps on from it, generate.js)
      const firstLayout = Number.isFinite(keepMet) ? dioramaSession.request.firstLayout || dioramaSession.report.layout : undefined;
      // (and the first build's stage, so a press built again does not look like it: generate.js, measured only then)
      const firstStage = Number.isFinite(keepMet) ? dioramaSession.firstStage || null : null;
      const request = { text, mode, themeId, seed, blueprint, ...(aiFailed ? { aiFailed } : {}), ...(vary ? { vary } : {}), ...(Number.isFinite(keepMet) ? { keepMet, firstLayout, ...(firstStage ? { firstStage } : {}) } : {}), ...(layout ? { layout } : {}), ...(modules ? { modules } : {}), ...(mood ? { mood } : {}), ...(escape ? { escape } : {}), ...(window.levelStudioDev?.noFlow ? { noFlow: true } : {}) };
      const buildStarted = Date.now();
      // (2026-12-09, docs chapter 70) a first build with a fresh seed and a press of 「別の配置で作る」 are compared with
      // the stages made before (novelBuild.js): one like a stage made before is built again another way. A seed given
      // (the card's type / world switch, a saved stage, a tool) is built as asked, unless a tool asks for it (novelty).
      const compare = !window.levelStudioDev?.noNovelty && (!Number.isFinite(fixedSeed) || !!vary || !!window.levelStudioDev?.novelty);
      const novel = compare ? generateNovel(request, readPrints()) : null;
      const result = novel ? novel.result : generateDiorama(request);
      // (the stage is remembered by its print only: never the stage or its sentence)
      try {
        const fp = novel ? novel.fp : stageFingerprint(result);
        recordPrint({ fp, cell: novel ? novel.cell : stageCell(fp) });
      } catch { /* a print that cannot be made or kept never stops a build */ }
      // (the seed and press number the kept build was made with, so a saved stage and the next press follow it)
      const made = novel?.made?.vary && novel.made.vary !== request.vary ? { vary: novel.made.vary, novelFirst: !request.vary } : {};
      // (2026-11-24, docs chapter 49) where the time went: the AI, the wait before the build, the build, the drawing
      window.__dioramaTimes = { aiMs, beforeBuildMs: buildStarted - started - aiMs, buildMs: Date.now() - buildStarted, timings: result.report.timings || null, pressKept: result.report.pressKept || null };
      applyDioramaResult(result, { ...request, ...made }, text, started, controller, `${aiFailedNotice(aiFailed, aiError, keepLocal)}${ownNote && `${ownNote}。`}`);
    } catch (error) {
      setDioramaStatus(`生成できませんでした: ${error.message}`);
    } finally {
      if (dioramaControllerRef.current === controller) { dioramaControllerRef.current = null; setDioramaBusy(false); }
    }
  };
  // (2026-11-24, docs chapter 48) the AI did not answer: said in the status that stays after the build
  // (2026-12-15, ch.80) 「（登録したキーも使えませんでした）」 when the registered key was tried first
  const aiFailedNotice = (aiFailed, error, kept) => withOwnKeyFailNote(!aiFailed ? '' : kept
    ? 'AIが読めなかった文なので、「別の配置で作る」も手元の読み取りで作りました（AIは呼んでいません。AIで読み直すときは「AIでもう一度読む」）。'
    : aiFailed === 'busy' ? 'AIが混み合っているので、手元の読み取りで作りました（「AIでもう一度読む」で読み直せます）。'
      : aiFailed === 'timeout' ? 'AIが答えなかったので、手元の読み取りで作りました（「AIでもう一度読む」で読み直せます）。'
      // (2026-12-14, ch.79) the proxy's own reasons (used up, not ready, signed out), and a plain line for its other failures
      : failureNote(aiFailed, error?.usage) ? `${failureNote(aiFailed, error?.usage)}。`
      : error?.code === 'AI_PROXY' ? 'AIの読み取りに失敗したので、手元の読み取りで作りました（「AIでもう一度読む」で読み直せます）。'
      : `AIの読み取りに失敗したので、手元の読み取りで作りました（${error ? explainAIError(error) : ''}）。`, error?.ownKey);
  // a built stage (one, or several joined) into the editor
  const applyDioramaResult = (result, request, text, started, controller, notice = '') => {
      if (dioramaControllerRef.current !== controller) return;
      handleCancelGeneration();
      setExportStatus('');
      setStageLoading(true);
      if (window.__dioramaTimes) { window.__dioramaTimes.appliedAt = Date.now(); window.__dioramaTimes.totalToApplyMs = Date.now() - started; }
      // (2026-11-26, docs chapter 50) where the stage's places are (start, goal, named places), for tools/exe_check.mjs to
      // see whether a walk from the gate got into the house (read only by the tools)
      window.__dioramaPlaces = { goal: result.plan?.anchors?.goal || null, districts: (result.plan?.districts || []).map(d => ({ name: d.name, p: d.p })) };
      setIsPlaying(false); setIsLocked(false); setPlayProgress(null);
      setDocumentId(crypto.randomUUID());
      setHasOpenedProject(true);
      // (2026-12-09, docs chapter 67) the shelf's own models as the look of the things of their label, when chosen before
      // the build (the colliders and the checks stay the stage's own)
      const own = shelfUse.on && shelfItems.length ? applyShelf(result.objects, shelfItems, { share: shelfUse.share }) : null;
      const built = own ? own.objects : result.objects;
      const ownLine = own ? countsLine(own.counts) : '';
      window.__dioramaShelf = own ? { counts: own.counts, share: shelfUse.share } : null;
      setObjects(built);
      setHistory([built]); setHistoryStep(0);
      historyRef.current = [built]; historyStepRef.current = 0;
      setSelectedIds([]); setIsDummySelected(false);
      setNaturePlan(null);
      setDesignRationale({
        overall_intent: result.report.story,
        key_decisions: result.report.checks.map(c => ({ object_id: result.objects[0]?.id || 'stage', reason: `${c.ok ? '✓' : '要確認'} ${c.label}（${c.detail}）` })),
        tradeoffs: result.report.repairs,
        diorama: { request: { ...request, seed: result.report.seed, layout: result.report.layout }, title: result.report.title, mode: result.report.mode, theme: result.report.themeId },
      });
      setDummyPos([...result.report.playStart]);
      setShowGrid(false);
      setGenerationMode(result.report.mode === 'fps' ? 'combat' : result.report.mode === 'athletic' ? 'platforming' : 'free');
      setInputText(text);
      // (2026-11-24, docs chapter 48) the first build of a sentence is kept for the presses (generate.js firstStage)
      // ((2026-12-09, docs chapter 70) a first build made with a press number to be unlike the stages before is a first build)
      const firstStage = request.vary && !request.novelFirst ? request.firstStage || null : { objects: result.objects, plan: result.plan };
      const { firstStage: _kept, ...plainRequest } = request;
      setDioramaSession({ report: result.report, plan: result.plan, firstStage, request: { ...plainRequest, seed: result.report.seed, layout: result.report.layout } });
      setDioramaRecheck(null);
      setDioramaEditNote(null);
      setSightState(null);
      setDioramaReportOpen(true);
      setDioramaCamera({ ...result.report.camera, revision: Date.now() });
      setLogs(prev => ({ ...prev, aiGenerateCount: prev.aiGenerateCount + 1, generationTimes: [...(prev.generationTimes || []), (Date.now() - started) / 1000], promptHistory: [...(prev.promptHistory || []), text] }));
      // (2026-11-23, docs chapter 47) a way of playing that cannot be built yet is said at once, not only on the card
      const cannot = (result.report.fidelity?.items || []).filter(i => i.cannotBuild).map(i => `「${i.quote || i.value}」`);
      setDioramaStatus(`${notice}「${result.report.title}」を作りました${result.report.joined ? `（${result.report.joined.stages.length}つのステージを橋でつないだ世界）` : ''}。${cannot.length ? `${cannot.join('')}の遊び方はまだ作れないため、ステージには入っていません。` : ''}${own ? (ownLine ? `モデル一覧のモデル：${ownLine}。` : 'モデル一覧のモデルで入れ替えられる物は、このステージにありませんでした。') : ''}ドラッグで回転、テストプレイで歩けます。`);
  };
  // the result card: same sentence, seed and AI reading, another map type and / or world
  const handleDioramaRebuild = ({ layout, themeId }) => {
    if (!dioramaSession) return;
    const r = dioramaSession.request;
    handleDioramaGenerate({ text: r.text, mode: dioramaSession.report.mode, themeId, layout, seed: dioramaSession.report.seed, modules: r.modules, mood: r.mood, escape: r.escape, blueprint: r.blueprint || null, useAI: false });
  };
  // developer entry (capture and exe-check tools): open a checked map from catalog.js by its id, without any list
  // on screen. Also reachable at start-up as ?diorama=<id> (see AppLauncher).
  const dioramaGenerateRef = useRef(handleDioramaGenerate);
  dioramaGenerateRef.current = handleDioramaGenerate;
  React.useEffect(() => {
    if (playOnly.hideChrome) return; // (2026-12-22) a play-only editor over this one leaves the tools on this one
    window.levelStudioDev = { ...(window.levelStudioDev || {}), catalogIds: () => CATALOG.map(e => e.id), openCatalogMap: id => {
      const entry = CATALOG.find(e => e.id === id);
      if (!entry) return false;
      setIsEditorStarted(true);
      dioramaGenerateRef.current({ ...catalogRequest(entry), useAI: false, catalogName: entry.name });
      return true;
    },
    // (2026-11-18) tools build a given request (text, mode, seed, layout) with the local reading, e.g. the same
    // request as an assembled skeleton and as the type it had before (tools/diorama_skeleton_capture.mjs)
    // (2026-11-24, docs chapter 49) with the stand-in AI (levelStudioDev.aiFail, sends nothing) a tool may ask for the AI path
    generateRequest: request => { setIsEditorStarted(true); dioramaGenerateRef.current({ ...request, useAI: !!(request.useAI && window.levelStudioDev?.aiFail) }); return true; },
    // (2026-12-09, docs chapter 67) tools use the shelf: whether the next build uses it ({ on, share }, not kept), and a
    // model of the app's own public folder put on it with a label (tools/model_shelf_capture.mjs)
    shelfUse: v => { setShelfUseState(v); return true; },
    shelfAddPublic: async (path, tag, name) => {
      const bytes = new Uint8Array(await (await fetch(publicAssetUrl(`/${path}.glb`))).arrayBuffer());
      const info = readGlb(bytes);
      if (!info.ok) return false;
      await putShelf({ id: `dev-${path}`, name: name || path, tag, url: glbDataUrl(bytes), info });
      await refreshShelf();
      return true;
    },
    shelfItems: () => listShelf().then(l => l.map(i => ({ id: i.id, name: i.name, tag: i.tag }))),
    shelfDelete: async id => { await deleteShelf(id); await refreshShelf(); return true; },
    // (2026-12-07, docs chapter 63) tools choose a piece by its name, or a spot on the ground [x, z], as a click would
    selectPiece: pick => {
      const objs = objectsRef.current || [];
      const o = Array.isArray(pick) ? objs.find(x => x.diorama?.kind === 'terrain') : objs.find(x => x.role === 'diorama' && x.name === pick);
      if (!o) return null;
      const point = Array.isArray(pick) ? [pick[0], 0, pick[1]] : [o.pos[0], o.pos[1] - o.size[1] / 2, o.pos[2]];
      dioramaPickRef.current = { id: o.id, point, forward: null };
      setSelectedIds([o.id]);
      return { id: o.id, pos: o.pos, point };
    } };
  }, [refreshShelf, playOnly.hideChrome]);
  // started from a map on the top page: generate it once the editor is up
  const initialDioramaRef = useRef(initialDiorama);
  React.useEffect(() => {
    const request = initialDioramaRef.current;
    if (!request) return;
    initialDioramaRef.current = null;
    setIsEditorStarted(true);
    handleDioramaGenerate(request);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // (ch.78) started from a stage saved to the account on the first top page (already read and checked there)
  const initialCloudStageRef = useRef(initialCloudStage);
  React.useEffect(() => {
    const request = initialCloudStageRef.current;
    if (!request) return;
    initialCloudStageRef.current = null;
    const id = crypto.randomUUID();
    let entry;
    try {
      entry = openProjectData(request.project, { id });
      if (!entry) return;
    } catch { alert(messageFor('bad_stage')); return; }
    setCloudLink({ documentId: id, stageId: request.stageId, title: request.title, updatedAt: request.updatedAt, userId: request.userId, entry });
    setIsEditorStarted(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps




  const selectedObj = selectedIds.length > 0 ? objects.find(o => o.id === selectedIds[selectedIds.length - 1]) : null;



  const naturalAppearance = useMemo(() => hasNatureAppearance(objects), [objects]);
  const spatialPlan = designRationale?.spatial_design?.plan;
  const spatialFinished = objects.some(o => !!o.spatialAppearance);
  const terrainFinished = objects.some(o => !!o.terrainProfile?.surfaceMaterial);
  const hasReviewViews = naturalAppearance || !!spatialPlan || !!designRationale?.generation_assembly;
  const generatedSpace = designRationale?.generation_space;
  const focus = useMemo(() => stageFocus(objects, generatedSpace), [objects, generatedSpace]);
  const natureViews = useMemo(() => {
    const views = spatialPlan ? spatialWalkingViews(objects, spatialPlan) : naturalAppearance ? walkingViews(objects) : designRationale?.generation_assembly ? derivedWalkingViews(objects) : [];
    if (hasReviewViews) {
      const framing = spatialPlan ? [] : presentationViews(objects, generatedSpace);
      const entry = framing.find(v => v.kind === 'entry');
      const feature = framing.find(v => v.kind === 'feature');
      if (entry && !spatialPlan && !naturalAppearance) {
        const oldEntry = views.findIndex(v => v.kind === 'entry');
        if (oldEntry < 0) views.push(entry);
        else views[oldEntry] = entry;
      }
      // A generated hill/valley with a road: entrance, rest and top views come from the road itself (a view that exists above is kept).
      if (!spatialPlan) for (const view of terrainViews(objects, designRationale)) if (!views.some(v => v.kind === view.kind)) views.push(view);
      const eye = feature ? { ...feature, kind: 'eye', label: '人の目線' } : eyeLevelView(objects, dummyPos);
      if (eye) views.push(eye);
    }
    return views;
  }, [objects, naturalAppearance, spatialPlan, designRationale, generatedSpace, hasReviewViews, dummyPos]);
  React.useEffect(() => { latestObjectsRef.current = objects; }, [objects]);
  const handleCancelVisualReview = () => visualReviewController.current?.abort();
  const handleVisualReview = async () => {
    if (visualReviewController.current || isLoading || isPlaying) return;
    const key = userApiKey.trim() || API_KEY;
    if (aiMode !== 'gemini' || !key) { setVisualReviewStatus(aiMode !== 'gemini' ? '画像を見て確認する機能は、マイページの「AI設定」でGeminiを選んだときだけ使えます。' : 'APIキーが設定されていません。マイページの「AI設定」で入力してください。'); return; }
    const source = objects, previousView = viewRequest;
    const request = logs.promptHistory.at(-1) || inputText.trim() || designRationale?.overall_intent || '';
    const controller = new AbortController();
    visualReviewController.current = controller;
    const timeout = setTimeout(() => controller.abort(new DOMException('見た目の確認が時間切れになりました。', 'TimeoutError')), 150000);
    setIsVisualReviewing(true); setSelectedIds([]); setIsDummySelected(false); setVisualReviewStatus('見た目の確認を始めます。');
    let validator = null;
    try {
      const genAI = new GoogleGenerativeAI(key);
      const result = await runVisualReview({
        objects: source, request, theme: stageTheme, mode: generationMode, views: natureViews, signal: controller.signal, onStatus: setVisualReviewStatus,
        // The same move as pressing the view button, then a photograph of what the person would see.
        capture: async view => {
          setViewRequest(previous => ({ kind: view.kind, revision: previous.revision + 1 }));
          await new Promise(resolve => setTimeout(resolve, 150));
          return captureRef.current ? captureRef.current(view) : null;
        },
        requestReview: (parts, schema) => requestNatureJSON({ signal: controller.signal, step: 'reviewing', onCall: countAiCall, timeoutMs: 70000, retryDelaysMs: [2000],
          model: genAI.getGenerativeModel({ model: cloudModel, generationConfig: { ...generationThinking(cloudModel), maxOutputTokens: 4096, temperature: 0.2, responseMimeType: 'application/json', responseSchema: schema } }), parts }),
        normalize: validateObjects,
        validate: candidate => (validator ||= createStructureValidator(source))(candidate),
      });
      let summary = visualReviewSummary(result);
      if (result.status === 'applied') {
        if (latestObjectsRef.current !== source) summary = '見た目の確認中にステージが編集されたため、追加は反映しませんでした。';
        else updateObjectsWithHistory(result.objects, false);
      }
      setVisualReviewStatus(summary);
      if (!['skipped', 'no-images'].includes(result.status)) setDesignRationale(previous => ({ ...previous, visual_review: {
        status: result.status, views: result.views, observations: result.observations,
        additions: result.additions.map(({ id, model, anchorId, reason }) => ({ id, model, anchorId, reason })) } }));
    } catch (error) {
      setVisualReviewStatus(controller.signal.aborted ? (controller.signal.reason?.name === 'TimeoutError' ? '見た目の確認が時間切れになりました。ステージは変更していません。' : '見た目の確認をキャンセルしました。') : `見た目の確認を完了できませんでした。${explainAIError(error)}`);
    } finally {
      clearTimeout(timeout);
      if (visualReviewController.current === controller) visualReviewController.current = null;
      setViewRequest(previous => ({ ...previousView, revision: previous.revision + 1 }));
      setIsVisualReviewing(false);
    }
  };
  // After a generation finished, the same review runs once on the new stage (the committed objects and views are read here).
  React.useEffect(() => {
    if (!visualReviewTicket || isLoading || isPlaying) return;
    setVisualReviewTicket(0);
    handleVisualReview();
  }, [visualReviewTicket, isLoading, isPlaying]); // eslint-disable-line react-hooks/exhaustive-deps
  const presentationView = natureViews.some(view => view.kind === viewRequest.kind && view.focusId);
  const playLookAt = useMemo(() => matchingPlayDirection(natureViews, dummyPos), [natureViews, dummyPos]);
  const natureBridges = useMemo(() => objects.filter(o => o.role === 'bridge'), [objects]);
  const atmosphere = useMemo(() => resolveAtmosphere(designRationale), [designRationale]);
  const atmosphereSun = useMemo(() => atmosphere ? sunDirection(atmosphere) : undefined, [atmosphere]);
  const ambience = useMemo(() => stageAmbience(objects, designRationale), [objects, designRationale]);
  const dioramaEnv = useMemo(() => objects.find(o => o.role === 'diorama' && o.diorama?.env)?.diorama.env || null, [objects]);
  const playTargetsOn = isPlaying && !!dioramaSession && !!dioramaEnv && dioramaSession.report.mode === 'fps';
  React.useEffect(() => () => { clearTimeout(shotTimer.current); }, []);
  // (2026-12-04, docs chapter 61) the world the renderer's options may depend on (render/foliage.js RENDER_ENV)
  RENDER_ENV.theme = dioramaEnv?.theme || null;
  // (2026-11-18) a joined world's areas, each with its own sky and light (diorama/areas.js); none for one stage
  const dioramaAreas = useMemo(() => joinedAreas(objects), [objects]);
  // what covers the 3D view on a diorama stage (result card or its reopen button, play row, edit bar): the camera
  // fits the stage into the largest free space around them. The edit bar counts as a band across the whole
  // width, its height rounded up, so selecting a piece (a wider bar) or an edit note does not move the view.
  const sceneBoxRef = useRef(null);
  const overlayRects = useOverlayRects(sceneBoxRef, '.diorama-report, .diorama-report-open, .diorama-editbar, .top-right-buttons', !!dioramaEnv && !!dioramaSession);
  const dioramaAvoid = useMemo(() => overlayRects.map(r => {
    if (!/diorama-editbar/.test(r.key)) return r;
    const h = Math.ceil(Math.max(r.h, 60) / 24) * 24;
    return { key: r.key, x: -1000, w: 100000, y: r.y + r.h - h, h };
  }), [overlayRects]);
  // Edits to a diorama stage are checked again automatically (reach, routes, loop, landmark) shortly after they stop.
  React.useEffect(() => {
    if (!dioramaSession || !dioramaEnv || isPlaying || objects === history[0] || dioramaRecheck?.objects === objects) return;
    const timer = setTimeout(() => {
      try {
        const result = recheckDiorama(objects, dioramaSession.plan);
        if (!result) return;
        setDioramaRecheck({ objects, result });
        const edit = dioramaEditRef.current;
        dioramaEditRef.current = null;
        setDioramaEditNote({ action: edit?.action || '編集', ...checkChange(edit?.before || dioramaRecheck?.result || dioramaSession.report, result) });
      } catch { /* keep the last result */ }
    }, 60);
    return () => clearTimeout(timer);
  }, [objects, dioramaSession, dioramaEnv, isPlaying, history, dioramaRecheck]);
  const selectedDioramaPiece = selectedIds.length === 1 ? objects.find(o => o.id === selectedIds[0] && o.role === 'diorama') : null;
  const handleDioramaReroll = () => {
    if (!selectedDioramaPiece || !dioramaSession) return;
    const label = selectedDioramaPiece.diorama?.title || selectedDioramaPiece.name;
    if (selectedDioramaPiece.diorama?.added || selectedDioramaPiece.diorama?.copyOf) {
      const next = rerollEdited(selectedDioramaPiece, dioramaSession, resolveTheme(dioramaSession.report.themeId, dioramaSession.report.mood));
      if (!next) return;
      dioramaEditRef.current = { action: `「${label}」を作り直しました`, before: (dioramaRecheck?.objects === objects ? dioramaRecheck.result : null) || dioramaSession.report };
      updateObjectsWithHistory(objects.map(o => (o.id === selectedDioramaPiece.id ? next : o)));
      setSelectedIds([next.id]);
      return;
    }
    dioramaEditRef.current = { action: `「${label}」を作り直しました`, before: (dioramaRecheck?.objects === objects ? dioramaRecheck.result : null) || dioramaSession.report };
    const result = rerollPiece(objects, dioramaSession, selectedDioramaPiece.name);
    if (!result) return;
    updateObjectsWithHistory(result.objects);
    const replaced = result.objects.find(o => o.role === 'diorama' && o.name === selectedDioramaPiece.name);
    setSelectedIds(replaced ? [replaced.id] : []);
    setDioramaSession(session => ({ ...session, request: result.request }));
    setDioramaRecheck({ objects: result.objects, result: result.analysis });
    { const edit = dioramaEditRef.current; dioramaEditRef.current = null; setDioramaEditNote({ action: edit?.action || '作り直し', ...checkChange(edit?.before, result.analysis) }); }
    setDesignRationale(previous => previous?.diorama ? { ...previous, diorama: { ...previous.diorama, request: { ...previous.diorama.request, pieceVariation: result.request.pieceVariation } } } : previous);
  };
  const sightPlan = () => dioramaSession && { ...effectivePlan(dioramaSession.plan, objects), mode: dioramaSession.report.mode, tactical: dioramaSession.report.tactical };
  const handleSightlines = () => {
    if (!dioramaSession) return;
    if (sightState?.visible && sightState.objects === objects) { setSightState(s => ({ ...s, visible: false })); return; }
    try {
      setSightState({ objects, result: analyzeSightlines(objects, sightPlan()), visible: true });
      // look from higher up so the coloured floor between the walls is readable
      setDioramaCamera({ position: [-22, 74, 42], target: [-9, 0, -1], revision: Date.now() });
    } catch (error) { setDioramaStatus(`射線を調べられませんでした: ${error.message}`); }
  };
  const handleProposeCover = () => {
    if (!dioramaSession || !sightState?.result?.gaps?.length) return;
    const theme = resolveTheme(dioramaSession.report.themeId, dioramaSession.report.mood);
    const proposal = proposeCover(objects, sightPlan(), sightState.result, theme, { recheck: recheckDiorama, Kit });
    if (!proposal.pieces.length) { setDioramaStatus('遮蔽物を置くと通れなくなる場所しかなかったため、置きませんでした。'); return; }
    beginDioramaEdit(`射線を切る壁を${proposal.pieces.length}枚置きました`);
    const next = [...objects, ...proposal.pieces];
    updateObjectsWithHistory(next);
    setSightState({ objects: next, result: analyzeSightlines(next, sightPlan()), visible: true });
    setDioramaStatus(`見通されやすく隠れる場所がない${proposal.placed.length}か所に低い壁を置きました（検査はすべて維持）。選んで移動・削除できます。`);
  };
  // every hand edit records what it was and the results before it, so the re-check can say what changed
  const currentChecks = () => (dioramaRecheck?.objects === objects ? dioramaRecheck.result : null) || dioramaSession?.report || null;
  const beginDioramaEdit = action => { dioramaEditRef.current = { action, before: currentChecks() }; };
  const dioramaTheme = () => resolveTheme(dioramaSession.report.themeId, dioramaSession.report.mood);
  const handleDioramaDelete = () => {
    if (!selectedDioramaPiece) return;
    beginDioramaEdit(`「${selectedDioramaPiece.diorama?.title || selectedDioramaPiece.name}」を消しました`);
    updateObjectsWithHistory(objects.filter(o => o.id !== selectedDioramaPiece.id));
    setSelectedIds([]);
  };
  const handleDioramaDuplicate = () => {
    if (!selectedDioramaPiece) return;
    const copy = duplicatePiece(objects, selectedDioramaPiece, { serial: ++dioramaSerialRef.current });
    if (!copy) { setDioramaEditNote({ action: '複製できませんでした', message: '隣に同じ大きさの空いた平らな場所がありません。広い範囲にまたがる部品（街区・照明の一式など）は複製できないため、「一覧から足す」を使ってください。' }); return; }
    beginDioramaEdit(`「${selectedDioramaPiece.diorama?.title || selectedDioramaPiece.name}」を複製しました`);
    updateObjectsWithHistory([...objects, copy]);
    setSelectedIds([copy.id]);
  };
  const handleDioramaAdd = itemId => {
    if (!dioramaSession) return;
    const serial = ++dioramaSerialRef.current;
    const piece = addPiece(objects, { itemId, theme: dioramaTheme(), near: selectedDioramaPiece, stageId: `${dioramaSession.report.seed}`, serial });
    if (!piece) { setDioramaEditNote({ action: '置けませんでした', message: '近くに平らで空いた場所が見つかりませんでした。別の部品を選んでから試してください。' }); return; }
    beginDioramaEdit(`「${piece.diorama.title}」を足しました`);
    updateObjectsWithHistory([...objects, piece]);
    setSelectedIds([piece.id]);
    setTransformType('translate');
  };
  // (2026-12-07, docs chapter 63) one sentence for the chosen place: read into words (the AI when there is a key, else the
  // words here), then the code finds the place, builds the change and checks it; a change that fails a check is not made
  const handleDioramaRegenerate = async text => {
    if (!dioramaSession || dioramaBusy || !text) return;
    // (2026-12-09, docs chapter 67) 「木を全部自分の木に」: the shelf's model for every thing of that label (no AI call)
    const shelfWords = readShelfWords(text);
    if (shelfWords) { handleShelfSentence(shelfWords); return; }
    const piece = selectedDioramaPiece;
    if (!piece) { setDioramaEditNote({ action: '作り直せませんでした', failed: true, message: '直したい所をクリックで選んでから、1文を書いてください。' }); return; }
    const pick = dioramaPickRef.current?.id === piece.id ? dioramaPickRef.current : null;
    let reading = readEditLocal(text), by = '手元の読み取り', ownNote = '';
    const apiKey = userApiKey.trim() || API_KEY;
    // (2026-12-14, ch.79) the own key as before, else the proxy when signed in; any failure keeps the words here
    const editRoute = chooseAIRoute({ aiMode, apiKey, signedIn, localReading: window.levelStudioDev?.localReading });
    const editUsage = await proxyUsageFor(editRoute);
    // (a proxy that did not read, or already says it cannot: the note says why, after 手元の読み取り)
    const editBlocked = editRoute === 'proxy' ? proxyBlockKind(editUsage) : null;
    if (editBlocked) by = `手元の読み取り。${proxyReason(editBlocked, editUsage)}`;
    if (editRoute === 'own' || (editRoute === 'proxy' && !editBlocked)) {
      setDioramaBusy(true);
      setDioramaEditNote({ action: 'AIが頼みを読み取っています…', message: '（置く場所・大きさはプログラムが決めます）' });
      try {
        const ai = editRoute === 'proxy'
          ? await requestReadingViaProxy({ proxy: aiProxy, kind: 'edit', text, selected: piece.diorama?.title || piece.name, unitHint: unitWords(text) || '', onCall: countAiCall, onUsage: takeAIUsage, ownKeyExpected: !!editUsage?.ownKey, onOwnKey: (ownKey, usage) => { ownNote = ownKeyNote(ownKey, usage); } })
          : await requestEditReading({ aiMode, GoogleGenerativeAI: window.levelStudioDev?.aiFail ? failingAI(window.levelStudioDev.aiFail) : GoogleGenerativeAI, apiKey, model: cloudModel, text, selected: piece.diorama?.title || piece.name, unitHint: unitWords(text) || '', temperature: window.levelStudioDev?.temperature, onCall: countAiCall });
        if (ai.action !== 'unknown' || reading.action === 'unknown') { reading = ai; by = 'AIの読み取り'; }
      } catch (error) {
        // the words here
        noteProxyFailure(error);
        if (error?.code === 'AI_PROXY') by = `手元の読み取り。${withOwnKeyFailNote(proxyReason(blueprintFailure(error), error.usage), error.ownKey)}`;
      }
      finally { setDioramaBusy(false); }
      // (an owner-key call is counted: said whichever reading is kept, also when its answer could not be read)
      if (ownNote) by = `${by}。${ownNote}`;
    }
    const before = currentChecks();
    // (after the merge with docs chapter 62) a big town takes a few seconds to check: say so before the work starts
    setDioramaBusy(true);
    setDioramaEditNote({ action: '作り直しています…', message: '作った後に、歩いて行けるか・ぶつからないかを確かめます（大きな町は数秒）' });
    await new Promise(resolve => setTimeout(resolve, 30));
    let result;
    try {
      result = applyEdit({ objects, session: dioramaSession, selection: { id: piece.id, point: pick?.point || null }, reading, serial: ++dioramaSerialRef.current, view: pick?.forward ? { forward: pick.forward } : null, before: before?.checks && dioramaRecheck?.objects === objects ? before : null });
    } finally { setDioramaBusy(false); }
    if (!result.ok) {
      // the bold title already says it; the line after it gives only the reason (no repeat of the title)
      const title = reading.action === 'unknown' || /^頼みを読み取れませんでした/.test(result.reason) ? '頼みを読み取れませんでした' : '作り直せませんでした';
      const why = result.reason.replace(/^(作り直せませんでした：|頼みを読み取れませんでした。?)/, '') || (result.help ? 'こんな頼み方ができます：' : '');
      setDioramaEditNote({ action: title, failed: true, message: `${why}${reading.action !== 'unknown' ? `（${by}）` : ''}`, help: result.help || null });
      return;
    }
    dioramaEditRef.current = null;
    updateObjectsWithHistory(result.objects);
    setDioramaRecheck({ objects: result.objects, result: result.analysis });
    setDioramaEditNote({ action: `${result.summary}${result.note || ''}（${by}）`, ...checkChange(before, result.analysis) });
    setSelectedIds(result.select && result.objects.some(o => o.id === result.select) ? [result.select] : []);
    window.__dioramaLastEdit = { text, reading, summary: result.summary };
  };
  // (2026-12-02, docs chapter 60 stage 4) a person's own model: placed as a new piece, or the look of the selected piece
  const handleDioramaModelPlace = ({ model, kindId, height }) => {
    if (!dioramaSession) return;
    const serial = ++dioramaSerialRef.current;
    const piece = addModelPiece(objects, { model, kindId, height, theme: dioramaTheme(), near: selectedDioramaPiece, stageId: `${dioramaSession.report.seed}`, serial });
    if (!piece) { setDioramaEditNote({ action: '置けませんでした', message: 'このモデルの大きさの、平らで空いた場所が近くに見つかりませんでした。高さを小さくするか、別の部品を選んでから試してください。' }); return; }
    beginDioramaEdit(`「${piece.diorama.title}」（自分のモデル）を置きました`);
    updateObjectsWithHistory([...objects, piece]);
    setSelectedIds([piece.id]);
    setTransformType('translate');
  };
  const handleDioramaModelLook = model => {
    if (!selectedDioramaPiece) return;
    const next = applyModelLook(selectedDioramaPiece, model);
    if (!next) { setDioramaEditNote({ action: '見た目を変えられませんでした', message: 'この部品には使えません。' }); return; }
    beginDioramaEdit(`「${selectedDioramaPiece.diorama?.title || selectedDioramaPiece.name}」の見た目を「${model.name}」にしました`);
    updateObjectsWithHistory(objects.map(o => (o.id === next.id ? next : o)));
  };
  const handleDioramaModelRestore = () => {
    const next = selectedDioramaPiece && restoreLook(selectedDioramaPiece);
    if (!next) return;
    beginDioramaEdit(`「${selectedDioramaPiece.diorama?.title || selectedDioramaPiece.name}」の見た目を元に戻しました`);
    updateObjectsWithHistory(objects.map(o => (o.id === next.id ? next : o)));
  };
  // (2026-12-09, docs chapter 67) the shelf
  const handleShelfAdd = async item => {
    try { await putShelf({ ...item, id: crypto.randomUUID() }); setDioramaEditNote({ action: `「${item.name}」をモデル一覧に入れました`, message: `ステージの「${shelfTag(item.tag)?.label}」と入れ替えられます。` }); }
    catch (e) { setDioramaEditNote({ action: 'モデル一覧に入れられませんでした', failed: true, message: e?.message || '' }); }
    refreshShelf();
  };
  const handleShelfDelete = async id => { await deleteShelf(id).catch(() => {}); refreshShelf(); };
  const handleShelfTag = async (id, tag) => { const it = shelfItems.find(i => i.id === id); if (it) { await putShelf({ ...it, tag }).catch(() => {}); refreshShelf(); } };
  // every thing of the item's label (or of the chosen piece only) drawn as the item; undone with 元に戻す (Ctrl+Z)
  const replaceWithShelf = (item, onlyPiece = null) => {
    const label = shelfTag(item.tag)?.label || '';
    const target = onlyPiece ? [onlyPiece] : objects;
    const r = applyShelf(target, [item], { tags: [item.tag] });
    const n = r.counts[item.tag] || 0;
    if (!n) { setDioramaEditNote({ action: '入れ替えられませんでした', failed: true, message: onlyPiece ? `選んだ部品には「${label}」がありません。` : `このステージには、入れ替えられる「${label}」がありません（形を組み合わせて作った物は入れ替えられません）。` }); return; }
    beginDioramaEdit(`${onlyPiece ? `「${onlyPiece.diorama?.title || onlyPiece.name}」の` : 'ステージの'}${label}${n}個を「${item.name}」にしました（当たり判定はそのまま）`);
    const byId = new Map(r.objects.map(o => [o.id, o]));
    updateObjectsWithHistory(onlyPiece ? objects.map(o => byId.get(o.id) || o) : r.objects);
  };
  const handleShelfRestore = (tag, onlyPiece = null) => {
    const label = shelfTag(tag)?.label || '';
    const changed = objects.map(o => (!onlyPiece || o.id === onlyPiece.id ? removeShelf([o], tag)[0] : o));
    if (changed.every((o, i) => o === objects[i])) { setDioramaEditNote({ action: '元に戻す物がありません', failed: true, message: `自分のモデルにした「${label}」はありません。` }); return; }
    beginDioramaEdit(`${onlyPiece ? `「${onlyPiece.diorama?.title || onlyPiece.name}」の` : 'ステージの'}${label}を元の見た目に戻しました`);
    updateObjectsWithHistory(changed);
  };
  const handleShelfSentence = words => {
    const label = shelfTag(words.tag)?.label || '';
    const onlyPiece = words.here && selectedDioramaPiece ? selectedDioramaPiece : null;
    if (words.restore) { handleShelfRestore(words.tag, onlyPiece); return; }
    // the newest model of that label (one the person put on the shelf before a sample)
    const list = shelfItems.filter(i => i.tag === words.tag);
    const item = [...list].sort((a, b) => (!!a.sample - !!b.sample) || (b.added || '').localeCompare(a.added || ''))[0];
    if (!item) { setDioramaEditNote({ action: '入れ替えられませんでした', failed: true, message: `モデル一覧に「${label}」のモデルがありません。「📦 自分のモデル」でモデルを一覧に入れてください。` }); return; }
    replaceWithShelf(item, onlyPiece);
  };
  // A saved diorama stage gets its design report and checks back (the build is deterministic from the stored request).
  React.useEffect(() => {
    if (!dioramaEnv) { if (dioramaSession) setDioramaSession(null); return; }
    if (dioramaSession || !designRationale?.diorama?.request) return;
    try {
      const saved = designRationale.diorama.request;
      const restored = saved.areas?.length > 1 ? (generateJoined(saved) || generateWorld({ ...saved, noJoin: true })) : generateDiorama(saved);
      setDioramaSession({ report: restored.report, plan: restored.plan, request: designRationale.diorama.request });
      setDioramaReportOpen(false);
      // (2026-12-08, docs chapter 65) a stage opened again (「この作業を再開」, a saved file) starts from its overview, not
      // from wherever the camera stood (recheck 9: right in front of a roof)
      if (restored.report?.camera) setDioramaCamera({ ...restored.report.camera, revision: Date.now() });
    } catch { /* the stage stays editable without the report */ }
  }, [dioramaEnv, dioramaSession, designRationale]);
  // A stage made by the earlier generators (opened from an old save) still gets its own check panels and the stair
  // connection; an empty editor and a diorama stage do not use them, so they stay hidden there.
  const oldPipelineStage = !dioramaEnv && objects.length > 0;
  const sceneBackgroundBase = dioramaEnv ? dioramaEnv.sky.bg : atmosphere ? atmosphere.horizon_color : spatialFinished || terrainFinished ? '#bbcfd5' : naturalAppearance ? '#a7bac4' : '#14141c'; // (docs chapter 64) the empty editor: a dark neutral in the logo's black
  // Outside a walled room the backdrop is dimmed so the room reads as the subject.
  const sceneBackground = useMemo(() => ambience?.backdrop ? dimHex(sceneBackgroundBase, ambience.backdrop) : sceneBackgroundBase, [ambience, sceneBackgroundBase]);
  const viewDistances = useMemo(() => {

    const groundObj = objects.find(o => o.role === 'ground' || o.role === 'terrain')

      || objects.reduce((a, b) => {

        if (!a) return b;

        return (a.size[0] * a.size[2] > b.size[0] * b.size[2]) ? a : b;

      }, null);



    if (!groundObj) {

      return { fogNear: 80, fogFar: 180, gridFade: 80, camFar: 2000, span: 60 };

    }

    // 地面の対角線の長さ

    const diag = Math.sqrt(groundObj.size[0] ** 2 + groundObj.size[2] ** 2);

    return {

      fogNear: Math.max(diag * 1.2, 80),   

      fogFar: Math.max(diag * 2.5, 180),   

      gridFade: Math.max(diag * 1.5, 80),  

      camFar: Math.max(diag * 5, 1000),
      span: diag,    

    };

  }, [objects]);
  // (a joined world is two or three islands wide: its fog starts farther out, or the far islands fade in the overview)
  // (2026-11-23, docs chapter 47) a very large stage (a 9-plateau U course is over 150 m across) pushes the fog out with
  // its size, or the overview is washed out
  const dioramaSpan = useMemo(() => { const b = dioramaSession?.report?.camera?.bounds; return b ? Math.hypot(b.max[0] - b.min[0], b.max[2] - b.min[2]) : 0; }, [dioramaSession]);
  const fogDistances = useMemo(() => dioramaEnv ? { ...viewDistances, fogNear: dioramaAreas.length ? 420 : Math.max(160, dioramaSpan * 1.6), fogFar: dioramaAreas.length ? 1100 : Math.max(520, dioramaSpan * 4) } : atmosphere ? atmosphereFog(atmosphere, viewDistances, viewDistances.span) : viewDistances, [atmosphere, viewDistances, dioramaEnv, dioramaAreas, dioramaSpan]);



  // プレイ中は選択を強制解除（ギズモがカメラ操作を邪魔しないように）

  React.useEffect(() => {

    if (isPlaying && selectedIds.length > 0) setSelectedIds([]);

  }, [isPlaying]); // eslint-disable-line

  React.useEffect(() => {
    if (canvasFocused || isPlaying) document.body.style.cursor = 'auto';
  }, [canvasFocused, isPlaying]);





  // (2026-12-22) the school gallery over the top page or the editor (the work stays).
  // 「この1文で作ってみる」: the usual build of the work's sentence (a new seed); the original work is remembered so that a
  // publish made with the same sentence is linked to it (originForPublish decides at publish time).
  const startTry = origin => {
    if (!origin?.sentence) return;
    setIsEditorStarted(true);
    handleDioramaGenerate({ text: origin.sentence, mode: 'auto', useAI: chooseAIRoute({ aiMode, apiKey: userApiKey.trim() || API_KEY, signedIn }) === 'own', fromPanel: true, galleryTry: origin });
  };
  // (2026-12-22) the top page's 新しく作る: the open work goes to 保存した作業を再開 first (canLeaveWorkspace saves it), then an
  // empty stage that is not saved until something is made (hasOpenedProject stays false) and not linked to a saved stage
  const startNewWork = () => {
    if (!canLeaveWorkspace()) return;
    applyWorkspace({ id: crypto.randomUUID(), project: { metadata: { game_mode: 'free' }, objects: [], logs: { ...createEmptyLogs(), participantId: logs.participantId } },
      editor: { inputText: '', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: false } });
    setHasOpenedProject(false);
    setCloudLink(null);
    setDioramaStatus('');
  };
  const startTryRef = useRef(startTry);
  startTryRef.current = startTry;
  // from the top page's gallery: built once the account corner has said who is signed in (the AI route depends on it)
  const pendingTryRef = useRef(initialGalleryTry);
  React.useEffect(() => {
    const origin = pendingTryRef.current;
    if (!origin) return undefined;
    const go = () => { if (pendingTryRef.current !== origin) return; pendingTryRef.current = null; startTryRef.current(origin); };
    if (account) { go(); return undefined; }
    const timer = setTimeout(go, 4000); // no answer: built with what is known
    return () => clearTimeout(timer);
  }, [account]);
  // 「エディタで開く」: the copy as a new work that is not saved anywhere (no cloud link; the current work is kept first)
  const openGalleryCopy = walk => {
    let entry = null;
    try { entry = openProjectData(walk.project, { id: crypto.randomUUID() }); } catch { alert(GALLERY_MESSAGES.bad_stage); return; }
    if (!entry) return;
    setCloudLink(null);
    setInputText(walk.sentence || '');
    setIsEditorStarted(true);
  };
  const initialGalleryCopyRef = useRef(initialGalleryCopy);
  React.useEffect(() => {
    const walk = initialGalleryCopyRef.current;
    if (!walk) return;
    initialGalleryCopyRef.current = null;
    openGalleryCopy(walk);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // play-only: the copy is opened (no autosave in this editor) and walked at once; a copy that cannot be read goes back
  const initialGalleryRef = useRef(initialGallery);
  React.useEffect(() => {
    const walk = initialGalleryRef.current;
    if (!walk) return;
    initialGalleryRef.current = null;
    let entry = null;
    try { entry = openProjectData(walk.project, { id: crypto.randomUUID() }); } catch { entry = null; }
    if (!entry) { setGalleryState({ notice: walkFailureMessage('bad_stage') }); onGalleryBack?.(); return; }
    setInputText(walk.sentence || '');
    setStageLoading(true); // 「読み込み中…」 in the corner until the models have loaded and a frame is drawn
    if (playOnly.startPlaying) setIsPlaying(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // play-only: Esc (once the view is unlocked) and the end of the walk go back to the gallery, which shows the same list
  React.useEffect(() => {
    if (!playOnly.hideChrome) return undefined;
    const key = event => {
      if (event.key !== 'Escape' || event.defaultPrevented || isLocked || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      onGalleryBack?.();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [isLocked, onGalleryBack, playOnly.hideChrome]);
  // a walk that stopped by itself right after it started (a start check failed) says so in the gallery
  const walkedRef = useRef(false), walkStartRef = useRef(null);
  React.useEffect(() => {
    if (!playOnly.hideChrome) return;
    if (isPlaying) { walkedRef.current = true; walkStartRef.current = Date.now(); return; }
    if (!walkedRef.current) return;
    if (stoppedEarly(walkStartRef.current)) setGalleryState({ notice: PLAY_ONLY_TEXT.stopped });
    onGalleryBack?.();
  }, [isPlaying]); // eslint-disable-line react-hooks/exhaustive-deps
  // the gallery opened in this editor: a walk is a play-only editor drawn over this one (this work stays as it is)
  const walkFromGallery = async item => {
    const walk = await openForWalk(galleryCloud, item);
    if (walk) { setIsPlaying(false); setGalleryWalk(walk); }
  };
  const leaveGalleryFor = () => { setGalleryWalk(null); resetGalleryState(); setShowGallery(false); };
  const tryFromGallery = item => { void galleryCloud.count('try', item.id); leaveGalleryFor(); startTry(tryOrigin(item)); };
  const editFromGallery = walk => { leaveGalleryFor(); openGalleryCopy(walk); };
  const closeGallery = () => setShowGallery(false);
  const galleryPage = showGallery && !galleryWalk && <React.Suspense fallback={null}><GalleryPage cloud={galleryCloud} backLabel={isEditorStarted ? 'エディタに戻る' : 'トップへ戻る'}
    onBack={closeGallery} onWalk={walkFromGallery} onTry={tryFromGallery} /></React.Suspense>;
  const galleryWalkLayer = galleryWalk && <div className="gallery-walk-layer">
    <App initialGallery={galleryWalk} onGalleryBack={() => setGalleryWalk(null)} onGalleryTry={tryFromGallery} onGalleryEdit={editFromGallery} />
  </div>;
  // 「学内に公開」: only the saved stage open now, with no changes since it was saved (else 「先に保存してください」)
  const publishCheck = () => publishBlocker({ cloudLink, documentId, userId: account?.user?.id, currentEntry: historyRef.current[historyStepRef.current] });
  // the title and sentence sent: invisible characters are taken out (the confirm step says so when there were any)
  const publishWords = () => {
    const titled = publishTitle(cloudLink?.title || defaultTitle(inputText || logs.promptHistory?.[0]));
    const said = publishSentence({ inputText, promptHistory: logs.promptHistory, title: titled.title });
    return { title: titled.title, sentence: said.sentence, hasSentence: said.hasSentence, stripped: titled.stripped || said.stripped };
  };
  const openPublish = () => { setIsPlaying(false); setPublishing({ blocked: !publishCheck().ok, stripped: publishWords().stripped }); };
  const publishToGallery = async () => {
    const check = publishCheck();
    if (!check.ok) return { ok: false, code: 'save_first' };
    const { title, sentence, hasSentence } = publishWords();
    if (!title) return { ok: false, code: 'bad_title' };
    // the picture: the whole stage (as the 全体 view), from the 3D view as drawn
    if (dioramaSession) setDioramaCamera({ ...dioramaSession.report.camera, revision: Date.now() });
    else setViewRequest(previous => ({ kind: 'overview', revision: previous.revision + 1 }));
    await new Promise(resolve => setTimeout(resolve, 400));
    const shot = captureRef.current ? await captureRef.current({ kind: 'overview' }) : null;
    if (!shot?.data) return { ok: false, code: 'no_picture' };
    let thumbDataUrl;
    try { thumbDataUrl = await thumbFromCanvasDataUrl(`data:${shot.mimeType || 'image/jpeg'};base64,${shot.data}`); } catch { return { ok: false, code: 'no_picture' }; }
    // a work with no sentence of its own (the title stands in) is never linked or grouped
    const result = await galleryCloud.publish({ stageId: check.stageId, title, sentence, noSentence: !hasSentence, fromItem: hasSentence ? originForPublish(galleryOrigin, sentence) : null,
      project: publishableProject(buildProjectFile()), thumbDataUrl });
    if (result?.code === 'signed_out') refreshAccount();
    return result;
  };
  if (!isEditorStarted) {
    return (
      <><LandingPage
        scenes={DIORAMA_STARTERS}
        drafts={recovery.drafts}
        storageWarning={recovery.error}
        hasCurrentWork={true}
        onRestoreDraft={handleRestoreDraft}
        account={account} onAccountChange={setAccount} accountRefreshKey={accountRefreshKey}
        cloudStages={stageCloud} onOpenCloudStage={openCloudStage} onRenamedCloudStage={renamedCloudStage} onDeletedCloudStage={deletedCloudStage} onSignedOut={refreshAccount} onAIKeyChange={refreshAIUsage}
        gallery={galleryCloud} shares={shareCloud} onOpenGallery={() => setShowGallery(true)}
        onLaunch={() => setIsEditorStarted(true)} onNew={startNewWork}
        onSelectScene={scene => { setIsEditorStarted(true); handleDioramaGenerate({ ...catalogRequest(scene.entry), useAI: false, catalogName: scene.title }); }}
      /><SampleGenerationOverlay job={sampleJob} onCancel={() => sampleControllerRef.current?.abort()} />{galleryPage}{galleryWalkLayer}</>
    );
  }
  // (2026-12-14, ch.79) what the sentence box and AI settings say about the proxy (core/aiUsageText.js)
  const ownAIKey = userApiKey.trim() || API_KEY;
  const panelAIRoute = chooseAIRoute({ aiMode, apiKey: ownAIKey, signedIn });
  const panelCanReadAI = panelAIRoute === 'own' || (panelAIRoute === 'proxy' && proxyCanRead(proxyUsage));
  const proxyUsageLine = usageLine(proxyUsage) || 'ログイン中 ／ AIの中継で読み取ります';
  // (2026-12-18 final UI round) a short line: no model ids or connection states
  const aiSummary = aiMode !== 'gemini' ? 'ローカルAIで読み取ります'
    : panelAIRoute === 'proxy' ? (proxyUsage?.ownKey ? OWN_KEY_SUMMARY : proxyUsageLine)
    : ownAIKey ? 'AIで読み取ります' : account?.status === 'signed_out' ? signInHint() : '手元で読み取ります';
  // (own-key people see nothing new: the line is only for the proxy, or for signing in to use it)
  // (2026-12-15, ch.80) with a registered key AI settings says so on top (ownKeyLast4); without one the line adds how to get one
  const aiSettingsProxyLine = panelAIRoute === 'proxy' ? (proxyUsage?.ownKey ? '' : withRegisterHint(proxyUsageLine)) : !ownAIKey && account?.status === 'signed_out' ? signInHint() : '';

  return (<>
    {galleryWalkLayer}
    <div className={`app ${canvasFocused ? 'canvas-focused' : ''} ${compactEditor ? 'compact-editor' : ''} ${compactInputOpen ? 'compact-input-open' : ''} ${playOnly.hideChrome ? 'play-only' : ''}`} inert={galleryWalk ? true : undefined} onKeyDown={event => {
      if (event.key === 'Escape' && compactEditor && !isPlaying && !event.target.closest('dialog')) closeCompactPanels();
    }}>
      {compactEditor && !canvasFocused && (isLeftSidebarOpen || isRightSidebarOpen) && <button type="button" className="compact-panel-backdrop" aria-label="パネルを閉じて地図に戻る" onClick={closeCompactPanels} />}
      {showAISettings && <AISettings mode={aiMode} setMode={setAiMode} model={cloudModel} setModel={setCloudModel} apiKey={userApiKey} setApiKey={setUserApiKey} environmentKey={API_KEY} localUrl={localAIUrl} setLocalUrl={setLocalAIUrl} connection={aiConnection} setConnection={setAIConnection} proxyLine={aiSettingsProxyLine} ownKeyLast4={proxyUsage?.ownKey?.last4 || ''} signedIn={signedIn} onClose={() => setShowAISettings(false)} />}
      {showGuide && <React.Suspense fallback={null}><GuidePage backLabel="エディタに戻る" onBack={() => setShowGuide(false)} /></React.Suspense>}
      {galleryPage}
      {cloudSave && <CloudSaveDialog initialTitle={cloudSave.target?.title || defaultTitle(inputText || logs.promptHistory?.[0])} overwriting={cloudSave.target?.title || null}
        onSave={title => saveToCloud(title, cloudSave.asNew)} onSignedOut={refreshAccount} onClose={() => setCloudSave(null)} />}
      {publishing && <React.Suspense fallback={null}><PublishDialog gallery={galleryCloud} blocked={publishing.blocked} stripped={publishing.stripped} onPublish={publishToGallery} onSignedOut={refreshAccount} onClose={() => setPublishing(null)} /></React.Suspense>}
      {showCloudList && <CloudStagesDialog cloud={stageCloud} gallery={galleryCloud} shares={shareCloud} onOpen={openCloudStage} onRenamed={renamedCloudStage} onDeleted={deletedCloudStage} onSignedOut={refreshAccount} onClose={() => setShowCloudList(false)} />}

      {!playOnly.hideChrome && <SidebarLeft
        isOpen={isLeftSidebarOpen}

        setIsOpen={openLeftPanel}

        logs={logs}

        setLogs={setLogs}

        handleUndo={handleUndo}

        handleRedo={handleRedo}

        historyStep={historyStep}

        historyLength={history.length}

        objects={objects}

        selectedIds={selectedIds}

        setSelectedIds={setSelectedIds}

        setEditorMode={setEditorMode}

        evaluation={evaluation}
        dioramaMode={!oldPipelineStage}
        navigation={navigation}

        collisions={collisions}
        collisionPairs={collisionInspection.pairs}

        handleAIEvaluation={handleAIEvaluation}

        isEvaluating={isEvaluating}

        aiReview={aiReview}

        showDummy={showDummy} showDummyToggle={!dioramaEnv}

        setShowDummy={setShowDummy}

        handleDownloadCSV={handleDownloadCSV}

        designRationale={designRationale}
        spatialRecheck={spatialRecheck && spatialRecheck.plan === spatialPlan ? spatialRecheck.report : null}
        spatialRecheckStale={spatialRecheck?.objects !== objects}
        onSpatialRecheck={spatialPlan ? handleSpatialRecheck : null}
        onTerrainJoinRepair={handleTerrainJoinRepair}
        spatialChecking={isSpatialChecking}
        onCancelSpatialCheck={() => spatialCheckController.current?.abort()}
        spatialCheckDisabled={isLoading || isPlaying}
        onSpatialProblem={handleSpatialProblem}
        coverProposal={{ state: coverState?.objects === objects && coverState?.plan === spatialPlan ? coverState : null, busy: coverSearching, onSearch: handleCoverSearch, onAdopt: handleCoverAdopt, onDiscard: () => setCoverState(null), onCancel: () => coverController.current?.abort() }}
        routeDisplay={{ ...routeDisplay, onShow: handleRouteDisplay, onHide: () => setRouteDisplay({ enabled: false, selected: null }) }}

      />}



      <div className="viewport">

        {!playOnly.hideChrome && <TopToolbar
          onOpenAISettings={() => { setIsPlaying(false); setShowAISettings(true); }}
          hasSelection={(selectedIds.length > 0 && !dioramaEnv) || isDummySelected}
          renderQuality={renderQuality}
          onRenderQualityChange={value => { renderStatsRef.current = null; setRenderQuality(value); }}
          measuringPerformance={measuringPerformance}
          onTogglePerformance={() => setMeasuringPerformance(value => !value)}
          glbCover={glbCover}
          onToggleGlbCover={() => setGlbCover(value => !value)}
          canvasFocused={canvasFocused}
          onToggleCanvasFocus={() => setCanvasFocused(value => !value)}
          showGrid={showGrid}
          onToggleGrid={() => setShowGrid(value => !value)}
          gridDisabled={isPlaying || presentationView}

          editorMode={editorMode}

          setEditorMode={setEditorMode}

          transformType={transformType}

          setTransformType={setTransformType}

          handleSaveProject={handleSaveProject}

          fileInputRef={fileInputRef}

          handleLoadProject={handleLoadProject}

          setIsEditorStarted={(started) => { if (!started) { handleCancelGeneration(); autosave.flush(); } setIsEditorStarted(started); }}
          autosaveStatus={autosave.status} autosaveFailed={autosave.failed}
          cloud={cloudActions} onAccountChange={setAccount} accountRefreshKey={accountRefreshKey} onAIKeyChange={refreshAIUsage}
          onOpenGuide={() => { setIsPlaying(false); setShowGuide(true); }}
          onOpenGallery={() => { setIsPlaying(false); setShowGallery(true); }}
          onPublishGallery={openPublish}

        />}



        {compactEditor && !canvasFocused && !playOnly.hideChrome && <div className="compact-panel-actions" role="group" aria-label="編集パネル">
          <button type="button" className="tbtn" aria-expanded={isLeftSidebarOpen} aria-controls="hierarchy-panel" onClick={() => openLeftPanel(!isLeftSidebarOpen)}>一覧・確認</button>
          <button type="button" className="tbtn" aria-expanded={isRightSidebarOpen} aria-controls="inspector-panel" onClick={() => openRightPanel(!isRightSidebarOpen)}>選択の詳細</button>
          <button type="button" className="tbtn" aria-expanded={compactInputOpen} aria-controls="ai-generation-panel" onClick={() => { setCompactInputOpen(value => !value); closeCompactPanels(); }}>{isLoading ? 'AI入力（生成中）' : 'AI入力'}</button>
        </div>}

        {exportStatus && !isPlaying && <div className="export-status" role="status" aria-live="polite"><span>{exportStatus}</span>{!isExporting && <button type="button" className="tbtn" aria-label="3D出力の通知を閉じる" onClick={() => setExportStatus('')}>閉じる</button>}</div>}
        {/* プレイ中のクロスヘアとロック解除中の案内 */}

        {isPlaying && (

          <>

            <div className={`crosshair${playTargetsOn && shotMark ? ` shot-${shotMark.kind}` : ''}`} />
            {playTargetsOn && shotMark?.kind === 'hit' && <div key={shotMark.at} className="target-hit-marker" aria-label="命中"><i /><i /><i /><i /><span>HIT</span></div>}
            {playTargetsOn && <button type="button" className="target-sound-toggle" aria-pressed={targetSound} onMouseDown={event => event.stopPropagation()} onClick={toggleTargetSound}>射撃音 {targetSound ? 'ON' : 'OFF'}</button>}
            {playTargetsOn && targetCount?.total > 0 && (
              <div className="play-targets" role="status" aria-live="polite">
                <strong>的 {targetCount.hit} / {targetCount.total}</strong>
                <span>{targetCount.hit === targetCount.total ? '全部当たりました。R で置き直し' : 'クリックで撃つ ・ R で置き直し'}</span>
              </div>
            )}
            {playProgress && (playProgress.checkpointTotal > 0 || playProgress.hasGoal || playProgress.flow) && (
              <div className="play-progress" role="status" aria-live="polite">
                {/* (2026-12-18 final UI round) one plain line: the goal, or the checkpoints passed */}
                <strong>{playProgress.goalReached ? 'ゴールに到着' : playProgress.checkpointTotal > 0 ? `チェックポイント ${playProgress.checkpointCount} / ${playProgress.checkpointTotal}` : 'プレイ中'}</strong>
                <span>{playProgress.message}</span>
              </div>
            )}

            {!isLocked && !playOnly.hideChrome && (

              <div className="play-lock-hint">

                画面クリックで視点操作を開始 / Escで解除

              </div>

            )}

          </>

        )}



        {/* (2026-11-23, docs chapter 47) after a build, until the pieces and models are drawn (the grid alone showed for seconds) */}
        {stageLoading && !isLoading && !playOnly.hideChrome && <div className="stage-loading" role="status" aria-live="polite"><div className="spinner" /><span>ステージを読み込んでいます…</span></div>}
        {isLoading && (

          <div className="overlay">

            <div className="spinner" />

            <div>ステージを作っています…</div>
            <p className="generation-overlay-status" role="status">{generationStatus}</p>
            <button type="button" className="btn b-gray" onClick={handleCancelGeneration}>生成をキャンセル</button>

          </div>

        )}

        {isEvaluating && (

          <div className="overlay">

            <div className="spinner" />

            <div style={{ color: 'var(--accent-2)' }}>AIがプレイアビリティを審査中...</div>

          </div>

        )}



        <div ref={sceneBoxRef} style={{ flex: 1, minHeight: 0, background: '#14141c', position: 'relative' }}>
          <StageStateOverlay waiting={dioramaBusy && !/…$/.test(dioramaEditNote?.action || '') ? dioramaStatus : ''}
            empty={!objects.length && !dioramaSession && !dioramaBusy && !isPlaying && !sampleJob && !canvasFocused} />
          {measuringPerformance && <RenderPerformanceReadout key={renderQuality} statsRef={renderStatsRef} />}
          {/* ▶ 右上のボタン群：テストプレイ関連とGLB出力を横並びに配置 */}

          {playOnly.hideChrome ? <div className="play-only-corner" role="group" aria-label={PLAY_ONLY_TEXT.label}>
            <p className="play-only-hint">{sharedWalk ? (isLocked ? SHARE_TEXT.backLocked : `${isPlaying ? `${PLAY_ONLY_TEXT.start} ・ ` : ''}${SHARE_TEXT.back}`) : playOnlyHint({ isLocked, isPlaying })}</p>
            {(stageLoading || loadingModels) && <p className="play-only-loading" role="status">{PLAY_ONLY_TEXT.loading}</p>}
            {!isLocked && <div className="play-only-buttons">
              <button type="button" className="tbtn" onClick={() => onGalleryBack?.()}>{sharedWalk ? SHARE_TEXT.backButton : PLAY_ONLY_TEXT.backButton}</button>
              {hasOwnSentence(initialGallery?.item) && onGalleryTry && <button type="button" className="tbtn" onClick={() => onGalleryTry(initialGallery.item)}>{PLAY_ONLY_TEXT.tryThis}</button>}
              {onGalleryEdit && <button type="button" className="tbtn" onClick={() => onGalleryEdit(initialGallery)}>{PLAY_ONLY_TEXT.edit}</button>}
            </div>}
          </div> : <div className="scene-review-row">
          {hasReviewViews && !isPlaying && <div className="stage-view-buttons" role="group" aria-label="景観の確認視点">
            <span>確認視点</span>
            {[['overview', '全体'], ['eye', '人の目線'], ['entry', '入口'], ['rest', spatialPlan ? '中庭' : '休憩地点'], ['vista', '高台'], ...(spatialPlan ? [['lane', '裏道']] : [])].map(([kind, label]) => <button key={kind} type="button"
              className={`tbtn ${viewRequest.kind === kind ? 'on' : ''}`} aria-pressed={viewRequest.kind === kind}
              disabled={kind !== 'overview' && !natureViews.some(v => v.kind === kind)}
              title={kind === 'overview' ? (spatialPlan ? '歩けるマップ全体を画面に収めます' : 'ステージ全体を画面に収めます') : 'この地点へ視点とテストプレイの開始位置を移します'}
              onClick={() => {
                const view = natureViews.find(v => v.kind === kind);
                if (view) setDummyPos([...view.feet]);
                setViewRequest(previous => ({ kind, revision: previous.revision + 1 }));
                setSelectedIds([]); setIsDummySelected(false);
              }}>{label}</button>)}
          </div>}
          {hasReviewViews && !isPlaying && <div className="stage-view-buttons visual-review-controls" role="group" aria-label="AIによる見た目の確認">
            <button type="button" className={`tbtn ${isVisualReviewing ? 'on' : ''}`} disabled={isLoading || isVisualReviewing}
              title="人の目線・入口・休憩地点・高台の画像を撮り、AIが見た目の問題を指摘して追加パーツを置きます（元に戻せます）"
              onClick={handleVisualReview}>{isVisualReviewing ? '確認中…' : '👁 AIに見た目を確認させる'}</button>
            {isVisualReviewing && <button type="button" className="tbtn" onClick={handleCancelVisualReview}>キャンセル</button>}
            <label title="生成が終わるたびに、同じ確認を1回自動で行います。AI通信が1回増えます。"><input type="checkbox" checked={autoVisualReview}
              onChange={event => { setAutoVisualReview(event.target.checked); try { globalThis.localStorage?.setItem('world-studio-visual-review', event.target.checked ? '1' : '0'); } catch { /* storage unavailable */ } }} /> 生成後に自動で確認</label>
          </div>}
          {visualReviewStatus && !isPlaying && <div className="visual-review-note" role="status">
            <p>{visualReviewStatus}</p>
            {!isVisualReviewing && designRationale?.visual_review?.observations?.length > 0 && <ul>
              {designRationale.visual_review.observations.map((o, i) => <li key={i}><strong>{o.label}</strong>：{o.problem}{o.fix ? ` → ${o.fix}` : ''}</li>)}
            </ul>}
            {!isVisualReviewing && <button type="button" className="tbtn" onClick={() => setVisualReviewStatus('')}>閉じる</button>}
          </div>}
          <div className="top-right-buttons">

            {isPlaying && (

              <div className="play-hint">

                {/* (2026-11-23, docs chapter 47) the car key only on a map with cars */}
                WASD: 移動 / Space: ジャンプ / マウス: 視点{playTargetsOn ? ' / クリック: 撃つ / R: 的を置き直す' : ''}{vehicleSpots(objects).length ? ' / E: 車の乗り降り' : ''} / Q: 前の場所に戻る / Esc: ロック解除

              </div>

            )}

            <button

              className={`scene-action play-btn ${isPlaying ? 'playing' : ''}`}
              aria-pressed={isPlaying}

              onClick={(e) => {

                e.currentTarget.blur();

                if (isPlaying && hasReviewViews) setViewRequest(previous => ({ ...previous, revision: previous.revision + 1 }));
                // a generated stage is always played from its start point
                if (!isPlaying && dioramaSession && dioramaEnv) setDummyPos([...dioramaSession.report.playStart]);
                setPlayProgress(null);
                setIsLocked(false);
                setIsPlaying(p => !p);

              }}

              title={isPlaying ? "テストプレイを終了" : dioramaSession && dioramaEnv ? "スタート地点から歩く" : "人型モデルの位置から歩く"}

            >

              <span className="scene-action-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">{isPlaying ? <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" /> : <path d="M9 5.5v13l10-6.5-10-6.5Z" fill="currentColor" />}</svg>
              </span>
              <span>{isPlaying ? 'プレイ終了' : 'テストプレイ'}</span>

            </button>

            <button className="scene-action glb-btn-inline" onClick={handleDownloadGLB} disabled={isExporting || loadingModels || isLoading || !!sampleJob || !objects.length} aria-busy={isExporting || loadingModels} title="ステージを3Dモデル（GLB）として書き出す">
              <span className="scene-action-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4" /></svg></span>
              <span>{isExporting ? '3D出力中…' : loadingModels ? 'モデル読込中…' : 'GLB出力'}</span>
            </button>

          </div>



          </div>}
          {/* the result card, its reopen button and the edit bar sit inside the 3D view, never over the generator dock */}
          {dioramaSession && dioramaReportOpen && !isPlaying && dioramaEnv && <DioramaReportCard report={dioramaSession.report} recheck={dioramaRecheck?.objects === objects ? dioramaRecheck.result : null}
            edited={objects !== history[0]}
            onOverview={() => setDioramaCamera({ ...dioramaSession.report.camera, revision: Date.now() })}
            sight={sightState?.visible ? sightState : null} sightStale={!!sightState?.visible && sightState.objects !== objects} onSightlines={handleSightlines} onProposeCover={handleProposeCover}
            onClose={() => setDioramaReportOpen(false)} />}
          {dioramaSession && !dioramaReportOpen && !isPlaying && dioramaEnv && <button type="button" className="tbtn diorama-report-open" onClick={() => setDioramaReportOpen(true)}>できたステージ</button>}
          {dioramaSession && !isPlaying && dioramaEnv && <DioramaEditBar selected={selectedDioramaPiece} transformType={transformType} setTransformType={setTransformType}
            onDuplicate={handleDioramaDuplicate} onReroll={handleDioramaReroll} onDelete={handleDioramaDelete} onAdd={handleDioramaAdd} onRegenerate={handleDioramaRegenerate}
            note={dioramaEditNote} busy={dioramaBusy} mode={stageMode(dioramaSession)}
            objects={objects} onModelPlace={handleDioramaModelPlace} onModelLook={handleDioramaModelLook} onModelRestore={handleDioramaModelRestore}
            shelf={shelfItems} onShelfAdd={handleShelfAdd} onShelfDelete={handleShelfDelete} onShelfTag={handleShelfTag} onReplaceAll={item => replaceWithShelf(item)} onShelfRestore={tag => handleShelfRestore(tag)}
            floorCount={floorCount} hasRoof={hasRoof} floorView={floorView} setFloorView={setFloorView} basementCount={basementCount} hasDeck={hasDeck} roofName={roofName} />}

          {missingAssetCount > 0 && <div className="missing-asset-note" role="status">古い形式のステージのため、この版に入っていないモデル・画像が {missingAssetCount} 個あり、箱や単色で表示しています。形と位置はそのままです。<button type="button" className="tbtn" onClick={() => setMissingAssetCount(0)}>閉じる</button></div>}
          {/* (2026-12-22) not drawn while a gallery work is walked over this editor */}
          <Canvas frameloop={galleryWalk ? 'never' : 'always'} shadows={quality.shadows} dpr={quality.dpr} camera={{ position: [15, 20, 15], fov: 50, far: viewDistances.camFar }} onPointerMissed={() => {

            if (!window.isDraggingGizmo && !isPlaying) {

              setSelectedIds([]);

              setIsDummySelected(false); // ★ 追加：空の場所をクリックでダミー選択解除

            }

          }}>



            <color attach="background" args={[sceneBackground]} />

            <fog attach="fog" args={[sceneBackground, fogDistances.fogNear, fogDistances.fogFar]} />
            {!dioramaEnv && (spatialFinished || terrainFinished || atmosphere) && <SceneSky horizon={sceneBackground} zenith={atmosphere?.zenith_color} glow={atmosphere?.sun_color} sun={atmosphereSun} groundTone={ambience?.groundTone ?? (atmosphere ? 0.5 : 1)} radius={Math.min(viewDistances.camFar * 0.8, 900)} />}



            {dioramaEnv && <DioramaEnvironment env={dioramaEnv} quality={quality} areas={dioramaAreas} playing={isPlaying} />}
            <DioramaCameraRig request={dioramaCamera} playing={isPlaying} avoid={dioramaAvoid} />
            {!isPlaying && dioramaEnv && sightState?.visible && sightState.objects === objects && <SightlineOverlay data={sightState.result} />}
            {!dioramaEnv && <StageLighting atmosphere={atmosphere} ambience={ambience} objects={objects} natural={naturalAppearance} spatial={spatialFinished || terrainFinished} landscape={!!designRationale?.spatial_design?.landscape_finish} quality={quality} />}
            {measuringPerformance && <RenderPerformanceSampler key={renderQuality} statsRef={renderStatsRef} />}
            <StageViewController objects={objects} views={natureViews} request={viewRequest} natural={hasReviewViews} spatial={!!spatialPlan} focus={focus} playing={isPlaying} />
            <StageCaptureBridge captureRef={captureRef} />
            <ClipAbove y={!isPlaying && floorView > 0 && roofCut != null ? roofCut : null} />
            <SpatialProblemOverlay view={!isPlaying && viewRequest.kind === 'problem' && viewRequest.checkedObjects === objects ? spatialProblemView(objects, viewRequest.plan, viewRequest.location) : null} />
            {!isPlaying && routeDisplay.enabled && spatialRecheck?.objects === objects && spatialRecheck?.plan === spatialPlan && <SpatialRouteOverlay routes={(spatialRecheck.report.routeViews || []).filter(route => !routeDisplay.selected || route.id === routeDisplay.selected)} />}
            {!isPlaying && coverState?.objects === objects && coverState?.plan === spatialPlan && coverState?.result?.candidate && <mesh position={coverState.result.candidate.pos} rotation={coverState.result.candidate.rot} renderOrder={11}>
              <boxGeometry args={coverState.result.candidate.size} />
              <meshBasicMaterial color="#63f3bc" transparent opacity={0.65} depthTest={false} />
            </mesh>}



            {showGrid && !dioramaEnv && !isPlaying && !presentationView && <mesh receiveShadow position={[0, -0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>

              <planeGeometry args={[400, 400]} />

              <shadowMaterial opacity={atmosphere ? 0.3 : 0.6} />

            </mesh>}



            {showGrid && !dioramaEnv && !isPlaying && !presentationView && <Grid position={[0, -0.04, 0]} args={[400, 400]} cellColor="#2a2a3a" sectionColor="#3d3c58" fadeDistance={viewDistances.gridFade} fadeStrength={1.5} />}



            {/* ★ 修正：人型モデルを選択・ギズモ移動できるようにする */}

            {showDummy && !dioramaEnv && !isPlaying && !(hasReviewViews && viewRequest.kind !== 'overview') && (

              <group>

                <mesh

                  position={dummyPos}

                  ref={dummyRef}

                  onClick={(e) => {

                    if (isPlaying || window.isDraggingGizmo) return;

                    e.stopPropagation();

                    setSelectedIds([]);

                    setIsDummySelected(true); // ★ クリックで選択状態にする

                  }}

                  onPointerOver={(e) => {

                    if (window.isDraggingGizmo) return;

                    e.stopPropagation();

                    document.body.style.cursor = 'pointer';

                  }}

                  onPointerOut={(e) => {

                    e.stopPropagation();

                    document.body.style.cursor = 'auto';

                  }}

                >

                  <React.Suspense fallback={

                    <mesh position={[0, 0.9, 0]}>

                      <boxGeometry args={[0.5, 1.8, 0.5]} />

                      <meshStandardMaterial color="hotpink" wireframe={true} />

                    </mesh>

                  }>

                    <DummyCharacter />

                  </React.Suspense>

                </mesh>



                {/* ★ ダミー用の移動ツール（ギズモ） */}

                {isDummySelected && (

                  <TransformControls

                    object={dummyRef}

                    mode="translate"

                    translationSnap={0.5}

                    onMouseDown={() => {

                      setOrbitEnabled(false);

                      window.isDraggingGizmo = true;

                    }}

                    onMouseUp={() => {

                      setOrbitEnabled(true);

                      setTimeout(() => { window.isDraggingGizmo = false; }, 100);

                      if (dummyRef.current) {

                        setDummyPos([

                          parseFloat(dummyRef.current.position.x.toFixed(2)),

                          parseFloat(dummyRef.current.position.y.toFixed(2)),

                          parseFloat(dummyRef.current.position.z.toFixed(2))

                        ]);

                      }

                    }}

                  />

                )}

              </group>

            )}



            {connectionPreview?.plan?.ok && connectionPreview.signature === connectionSignature && !isPlaying && <ConnectionPreview parts={connectionPreview.plan.parts} />}

            <group ref={groupRef}>
              {/* (2026-11-30, docs chapter 57) grass tufts, flowers and small stones on the natural ground (drawing only) */}
              <GroundCover objects={objects} jungle={dioramaSession?.report?.themeId === 'jungle_ruins'} />
              {/* (2026-12-01, docs chapter 59) the ceiling of the indoor types: shown while walking, always in a GLB copy */}
              <IndoorCeiling plan={ceilingPlan} show={isPlaying} />

              {objects.filter(obj => (!presentationView || !['spawn', 'goal', 'checkpoint', 'objective', 'exit'].includes(obj.role)) && (!obj.diorama?.cutCap || (!isPlaying && floorView > 0)) && (isPlaying || !floorView || (floorView > 0 ? floorOf(obj) < floorView && !obj.diorama?.roof : obj.diorama?.floor !== undefined ? obj.diorama.floor <= floorView : obj.diorama?.kind === 'terrain'))).map(obj => (obj.role === 'diorama' || obj.diorama?.kind === 'marker') ? (
                <DioramaObject key={obj.id} obj={obj} transformType={transformType} selectedIds={isPlaying ? [] : selectedIds} hideRoomLights={!!ceilingPlan}
                  hoverEnabled={!canvasFocused && !isPlaying} lampBoost={dioramaEnv?.lampBoost || 1}
                  onSelect={(id, isShift, pick) => { if (isPlaying) return; dioramaPickRef.current = pick ? { id, ...pick } : null; setIsDummySelected(false); setSelectedIds(prev => isShift ? (prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]) : [id]); }}
                  onTransformEnd={(id, t) => { if (obj.role === 'diorama') beginDioramaEdit(`「${obj.diorama?.title || obj.name}」を${transformType === 'rotate' ? '回しました' : '動かしました'}`); handleTransformEnd(id, t); }} setOrbitEnabled={setOrbitEnabled} />
              ) : (

                <GameObject

                  key={obj.id}

                  obj={obj}
                  natural={naturalAppearance || !!designRationale?.generation_assembly}
                  hoverEnabled={!canvasFocused && !isPlaying}
                  bridges={natureBridges}

                  editorMode={editorMode}

                  transformType={transformType}

                  selectedIds={isPlaying ? [] : selectedIds}

                  onSelect={(id, isShift) => {

                    if (isPlaying) return; // プレイ中は選択させない

                    setIsDummySelected(false); // ★ 追加：ブロックを選んだらダミーの選択を解除

                    if (isShift) {

                      setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);

                    } else {

                      setSelectedIds([id]);

                    }

                  }}

                  onTransformEnd={handleTransformEnd}
                  onModelSizeDetected={(id, path, size, defaultScale) => {
                    setObjects(previous => previous.map(item => {
                      if (item.id !== id) return item;
                      const currentPath = item.customModelUrl || `/${item.role}/${item.variant || 1}.glb`;
                      return currentPath === path ? applyNativeModelSize(item, path, size, defaultScale) : item;
                    }));
                  }}

                  setOrbitEnabled={setOrbitEnabled}

                  onColorCountDetected={handleModelColorCountDetected}

                />

              ))}

            </group>



            {playTargetsOn && <PlayTargets objects={objects} start={dioramaSession.report.playStart} seed={dioramaSession.report.seed} onCount={setTargetCount} onShot={handleShot} sound={targetSound} postprocessed={quality.ssao} />}
            {isPlaying ? (

              <FPSController

                objects={objects}
                mode={dioramaSession?.report.mode || generationMode}

                startPos={dummyPos} // ★ 追加：ダミーの位置をFPSコントローラーに渡す
                startLookAt={dioramaEnv && dioramaSession ? dioramaSession.report.playLookAt : playLookAt}
                onProgress={setPlayProgress}

                onLock={() => setIsLocked(true)}

                onUnlock={() => setIsLocked(false)}

              />

            ) : (

              <OrbitControls makeDefault enabled={orbitEnabled} />

            )}



          </Canvas>

        </div>



        {!playOnly.hideChrome && <BottomControl
          dioramaPanel={<DioramaGenerator onGenerate={request => handleDioramaGenerate({ ...request, fromPanel: true })} busy={dioramaBusy} status={dioramaStatus} canReadAI={panelCanReadAI}
            aiSummary={aiSummary}
            report={dioramaSession && dioramaEnv ? dioramaSession.report : null} checks={dioramaSession && dioramaEnv ? (dioramaRecheck?.objects === objects ? dioramaRecheck.result.checks : dioramaSession.report.checks) : undefined} lastText={dioramaSession?.request?.text || ''} onRebuild={handleDioramaRebuild} aiFailed={dioramaSession && dioramaEnv ? dioramaSession.request?.aiFailed || null : null}
            shelfLine={shelfLine} shelfUse={shelfUse} onShelfUse={setShelfUse} />}
        />}
      </div>



      {!playOnly.hideChrome && <SidebarRight
        isOpen={isRightSidebarOpen}

        setIsOpen={openRightPanel}

        selectedObj={selectedObj}

        handleStringChangeDirect={handleStringChangeDirect}
        handleCustomModelUpload={handleCustomModelUpload}

        handleCommit={handleCommit}

        handleNumericChangeDirect={handleNumericChangeDirect}

        handleDuplicate={handleDuplicate}

        handleRemove={handleRemove}

        handleClear={handleClear}
        objects={objects}
        selectedIds={selectedIds}
        connectionPreview={connectionPreview}
        onConnectionPreview={oldPipelineStage ? handleConnectionPreview : undefined}
        onConnectionConfirm={handleConnectionConfirm}
        onConnectionCancel={() => setConnectionPreview(null)}
        onConnectionRemove={handleConnectionRemove}
        connectionDisabled={isLoading || isPlaying}
        diorama={dioramaEnv ? { onCommit: () => { beginDioramaEdit('位置・向きを数値で変えました'); handleCommit(); } } : null}
      />}
      <SampleGenerationOverlay job={sampleJob} onCancel={() => sampleControllerRef.current?.abort()} />
    </div>
  </>);
}



