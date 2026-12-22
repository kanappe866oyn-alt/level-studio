import { useEffect, useId, useRef, useState } from 'react';
import AccountButton from './AccountButton.jsx';

export default function TopToolbar({
  editorMode, setEditorMode, transformType, setTransformType, hasSelection,
  handleSaveProject, fileInputRef, handleLoadProject, setIsEditorStarted,
  onOpenGuide, onOpenGallery = null, onPublishGallery = null, autosaveStatus, autosaveFailed,
  canvasFocused, onToggleCanvasFocus, showGrid, onToggleGrid, gridDisabled,
  renderQuality, onRenderQualityChange, measuringPerformance, onTogglePerformance,
  glbCover = false, onToggleGlbCover, cloud, onAccountChange, accountRefreshKey, onAIKeyChange, onOpenAISettings = null
}) {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsId = useId(), wrapper = useRef(null), toggle = useRef(null);
  useEffect(() => {
    if (!optionsOpen) return;
    const closeOutside = event => { if (!wrapper.current?.contains(event.target)) setOptionsOpen(false); };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [optionsOpen]);
  const run = action => () => { setOptionsOpen(false); action(); };
  return <div className="toolbar">
    <button type="button" className="studio-brand" title="トップページへ戻る（作業はそのまま残ります）" aria-label="トップページへ戻る" onClick={() => setIsEditorStarted(false)}><img className="studio-logo" src={`${import.meta.env.BASE_URL}brand/logo-mark-128.webp`} alt="" width="30" height="30" /><span className="studio-word">LEVEL STUDIO<small>3D LEVEL EDITOR</small></span></button>
    <button type="button" className={`tbtn focus-toggle ${canvasFocused ? 'on' : ''}`} aria-pressed={canvasFocused} onClick={onToggleCanvasFocus} title="左右のパネルとAI入力をまとめて切り替えます">{canvasFocused ? '↙ 編集パネルを戻す' : '⛶ キャンバスを広げる'}</button>
    <button type="button" className="tbtn" onClick={handleSaveProject}>保存</button>
    {hasSelection && !canvasFocused && !gridDisabled && <div className="tgroup" role="group" aria-label="選択した物の編集">
      {[['translate', '移動'], ['scale', '伸縮'], ['rotate', '回転']].map(([type, label]) => <button key={type} type="button" className={`tbtn ${editorMode === 'transform' && transformType === type ? 'on' : ''}`} aria-pressed={editorMode === 'transform' && transformType === type} onClick={() => { setEditorMode('transform'); setTransformType(type); }}>{label}</button>)}
    </div>}
    <div className="toolbar-options" ref={wrapper} onKeyDown={event => {
      if (event.key === 'Escape' && optionsOpen) { event.preventDefault(); event.stopPropagation(); setOptionsOpen(false); toggle.current?.focus(); }
    }}>
      <button type="button" className="tbtn" ref={toggle} data-gallery-opener="" aria-expanded={optionsOpen} aria-controls={optionsId} onClick={() => setOptionsOpen(value => !value)}>その他の操作</button>
      {optionsOpen && <div id={optionsId} className="toolbar-options-panel" role="group" aria-label="その他の操作">
        <section className="toolbar-option-section"><strong>ファイル・ヘルプ</strong>
        <button type="button" className="tbtn" onClick={() => { setOptionsOpen(false); fileInputRef.current.click(); }}>保存したファイルを開く</button>
        <button type="button" className="tbtn" onClick={run(onOpenGuide)}>操作ガイド</button>
        {onOpenGallery && <button type="button" className="tbtn" onClick={run(onOpenGallery)}>学内ギャラリー</button>}
        {/* (2026-12-22) the saved stage open now, to the school gallery (src/gallery/PublishDialog.jsx) */}
        {onPublishGallery && <button type="button" className="tbtn" onClick={run(onPublishGallery)}>学内に公開</button>}
        <button type="button" className="tbtn" onClick={run(() => setIsEditorStarted(false))}>トップへ</button>
        </section><section className="toolbar-option-section"><strong>表示設定</strong>
        <button type="button" className={`tbtn ${showGrid && !gridDisabled ? 'on' : ''}`} aria-label="編集用の補助線" aria-pressed={showGrid && !gridDisabled} onClick={run(onToggleGrid)} disabled={gridDisabled}>補助線</button>
        <label className="render-quality-control">表示品質 <select aria-label="表示品質" value={renderQuality} onChange={event => onRenderQualityChange(event.target.value)}>
          <option value="light">軽量</option><option value="standard">標準</option><option value="high">高品質</option>
        </select></label>
        {/* (2026-12-18 final UI round) the frame-time check is a developer tool, not for users */}
        {import.meta.env?.DEV && <button type="button" className={`tbtn ${measuringPerformance ? 'on' : ''}`} aria-pressed={measuringPerformance} onClick={run(onTogglePerformance)}>表示速度を確認</button>}
        </section>{onToggleGlbCover && <section className="toolbar-option-section"><strong>GLB出力</strong>
        {/* (2026-12-01, docs chapter 58) the ground cover (grass tufts, flowers, small stones) is left out of a GLB unless asked */}
        <button type="button" className={`tbtn ${glbCover ? 'on' : ''}`} aria-pressed={glbCover} onClick={run(onToggleGlbCover)} title="草・花・小石を GLB に入れると、ファイルが少し大きくなります">足元の草も入れる</button>
        </section>}
      </div>}
    </div>
    <input type="file" ref={fileInputRef} accept=".json" onChange={handleLoadProject} style={{ display: 'none' }} />
    <div className={`autosave-status ${autosaveFailed ? 'failed' : ''}`} role="status" aria-live="polite">{autosaveStatus}</div>
    <AccountButton variant="editor" cloud={cloud} onAccountChange={onAccountChange} refreshKey={accountRefreshKey} onAIKeyChange={onAIKeyChange} onOpenAISettings={onOpenAISettings} />
  </div>;
}
