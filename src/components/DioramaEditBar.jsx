// Edit bar at the bottom of the 3D view for a generated diorama. With a piece selected: what it is and the
// operations on it (move, turn, duplicate, rebuild this one piece, delete). With nothing selected only the list to
// add a piece from, limited to the items that suit the stage's mode. Below, the one-line result of the automatic re-check after each operation.
import React, { useState } from 'react';
import { addableFor } from '../diorama/editing.js';
import DioramaModelImport from './DioramaModelImport.jsx';
import { readShelfWords } from '../diorama/modelShelf.js';

export default function DioramaEditBar({ selected, transformType, setTransformType, onDuplicate, onReroll, onDelete, onAdd, note, busy, mode = null, objects = [], onModelPlace, onModelLook, onModelRestore, floorCount = 1, hasRoof = false, floorView = 0, setFloorView = null, basementCount = 0, hasDeck = false, roofName = null, onRegenerate = null, shelf = [], onShelfAdd = null, onShelfDelete = null, onShelfTag = null, onReplaceAll = null, onShelfRestore = null }) {
  const [modelOpen, setModelOpen] = useState(false);
  // (2026-12-10, docs chapter 71) a new stage (another build, a press, an opened one) closes the model panel: left open it
  // covered most of the new stage. Edits of the same stage (its id stays) keep it open.
  const stageId = objects.find(o => o.diorama?.stage)?.diorama.stage || null;
  const [panelStage, setPanelStage] = useState(stageId);
  if (panelStage !== stageId) { setPanelStage(stageId); setModelOpen(false); }
  // (2026-12-07, docs chapter 63) one sentence for the chosen place: the only input (the place's extent is read from the words)
  const [ask, setAsk] = useState('');
  const send = e => { e.preventDefault(); if (ask.trim() && !busy && onRegenerate) onRegenerate(ask.trim()); };
  // only what suits the stage's mode (every item when the mode is not known)
  const items = addableFor(mode);
  const groups = [...new Set(items.map(a => a.group))];
  const canEdit = !!selected && !busy;
  return (
    <div className={`diorama-editbar ${selected ? 'has-selection' : 'idle'}`} role="toolbar" aria-label="ジオラマの編集">
      <div className="deb-row">
        {selected ? <>
          <span className="deb-target" title={selected.diorama?.title || ''}><small>選択中</small> <strong>{selected.diorama?.title || selected.name}</strong></span>
          <button type="button" className={`tbtn ${transformType === 'translate' ? 'on' : ''}`} disabled={!canEdit} aria-pressed={transformType === 'translate'} onClick={() => setTransformType('translate')} title="矢印をドラッグして動かす">✥ 動かす</button>
          <button type="button" className={`tbtn ${transformType === 'rotate' ? 'on' : ''}`} disabled={!canEdit} aria-pressed={transformType === 'rotate'} onClick={() => setTransformType('rotate')} title="輪をドラッグして回す（22.5度ごと）">⟳ 回す</button>
          <button type="button" className="tbtn" disabled={!canEdit} onClick={onDuplicate} title="同じ部品を隣の空いた場所に置く">⧉ 複製</button>
          <button type="button" className="tbtn primary" disabled={!canEdit || !!selected.diorama?.userModel} onClick={onReroll} title="選んだ部品1つだけを別の形・色で作り直します（ほかの部品と編集はそのまま）">⟲ この部品を作り直す</button>
          <button type="button" className="tbtn danger" disabled={!canEdit} onClick={onDelete} title="この部品を消す（Undoで戻せます）">✕ 消す</button>
        </> : <span className="deb-target"><small>部品をクリックすると編集できます</small></span>}
        <select className="sel deb-add" value="" disabled={busy} aria-label="一覧から部品を足す" onChange={e => { if (e.target.value) onAdd(e.target.value); }}>
          <option value="">＋ 一覧から足す</option>
          {groups.map(g => <optgroup key={g} label={g}>{items.filter(a => a.group === g).map(a => <option key={a.id} value={a.id}>{a.label}</option>)}</optgroup>)}
        </select>
        {/* (2026-12-04, docs chapter 61 stage 2) which floors the editor shows (a building with upper floors) */}
        {(floorCount > 1 || hasRoof || basementCount > 0) && setFloorView && <label className="deb-floors" title="上の階と屋根を外して、その階の部屋を上から見る（テストプレイでは全部の階と屋根が出ます）">
          <small>見る階</small>
          <select className="sel" value={floorView || 0} onChange={e => setFloorView(Number(e.target.value))} aria-label="見る階">
            <option value={0}>全部の階</option>
            {/* (2026-12-09, docs chapter 69) the floors under the ground: the ground and the floors over them taken off */}
            {Array.from({ length: basementCount }, (_, i) => basementCount - i).map(b => <option key={-b} value={-b}>地下{b}階部分（地面と上の階を外す）</option>)}
            {/* (a roof deck is the top level: 「N階部分」 under it takes it off; a cave's rock ceiling is its own roof) */}
            {Array.from({ length: hasDeck ? floorCount - 1 : floorCount }, (_, i) => i + 1).map(n => <option key={n} value={n}>{roofName && floorCount === 1 ? `中を見る（${roofName}を外す）` : `${n}階部分${hasDeck && n === floorCount - 1 ? '（屋上を外す）' : hasRoof && n === floorCount ? `（${roofName || '屋根'}を外す）` : ''}`}</option>)}
          </select>
        </label>}
        {onModelPlace && <button type="button" className={`tbtn ${modelOpen ? 'on' : ''}`} aria-pressed={modelOpen} disabled={busy} onClick={() => setModelOpen(o => !o)} onKeyDown={e => { if (e.key === 'Escape' && modelOpen) { e.stopPropagation(); setModelOpen(false); } }} title="自分の3Dモデル（.glb・.gltf・.obj・.fbx）を読み込む">📦 自分のモデル</button>}
      </div>
      {onRegenerate && <form className="deb-ask" onSubmit={send}>
        <input className="deb-ask-input" value={ask} onChange={e => setAsk(e.target.value)} disabled={busy} maxLength={80}
          placeholder={selected ? `「${selected.diorama?.title || selected.name}」をどう直す？ 例：学校に・広げて・レンガに・ここに森を足して` : 'クリックで場所を選んでから、どう直すかを1文で（例：この建物を学校に・木を全部自分の木に）'}
          aria-label="選んだ所を1文で作り直す" />
        {/* (docs chapter 67) 「木を全部自分の木に」 needs no chosen place */}
        <button type="submit" className="tbtn primary" disabled={busy || !ask.trim() || (!selected && !readShelfWords(ask))}>作り直す</button>
      </form>}
      {modelOpen && onModelPlace && <DioramaModelImport objects={objects} selected={selected} busy={busy} onPlace={onModelPlace} onLook={onModelLook} onRestore={onModelRestore} onClose={() => setModelOpen(false)}
        shelf={shelf} onShelfAdd={onShelfAdd} onShelfDelete={onShelfDelete} onShelfTag={onShelfTag} onReplaceAll={onReplaceAll} onShelfRestore={onShelfRestore} />}
      {note && <div className={`deb-note ${note.failed || note.broke?.length ? 'ng' : note.passed === note.total ? 'ok' : ''}`} role="status" aria-live="polite">
        <strong>{note.action}</strong>
        {note.message ? <span>{note.message}</span> : <>
          <span>→ 自動再検査 {note.passed}/{note.total}</span>
          {note.broke?.length > 0 && <span>満たさなくなった項目：{note.broke.join('、')}</span>}
          {note.fixed?.length > 0 && <span>満たすようになった項目：{note.fixed.join('、')}</span>}
          {!note.broke?.length && !note.fixed?.length && <span>{note.passed === note.total ? 'すべて満たしています' : '変化なし'}</span>}
        </>}
      </div>}
      {note?.help?.length > 0 && <ul className="deb-help" aria-label="できること">{note.help.map(h => <li key={h}>{h}</li>)}</ul>}
    </div>
  );
}
