// (2026-12-02, docs chapter 60 stage 4) 「自分のモデル」 on a diorama stage: choose a .glb (or one already in the
// stage), say what it is and how tall, then place it as a new piece or use it as the look of the selected piece
// (the piece keeps its colliders). The file is read here (diorama/userModels.js readGlb) before anything is placed.
// (2026-12-09, docs chapter 67) More files (.gltf with its .bin and pictures, .obj with its .mtl, .fbx: diorama/modelFiles.js
// makes each one .glb), the model shelf (a label on a model, kept across stages, used by the generator and to change every
// thing of that label at once), and a short help the first time the panel is opened.
import React, { useMemo, useState } from 'react';
import { readGlb, MODEL_KINDS, defaultHeight, dataUrlBytes, stageModels } from '../diorama/userModels.js';
import { ACCEPT, filesToGlb } from '../diorama/modelFiles.js';
import { SHELF_TAGS, shelfTag, slotCounts, shelfCounts } from '../diorama/modelShelf.js';
import { glbDataUrl, introSeen, markIntroSeen } from '../core/modelShelfStore.js';

const MAX_TOTAL = 100 * 1024 * 1024;
const kindFor = tag => shelfTag(tag)?.kind || 'prop';

export default function DioramaModelImport({ objects, selected, busy, onPlace, onLook, onRestore, onClose, shelf = [], onShelfAdd, onShelfDelete, onShelfTag, onReplaceAll, onShelfRestore }) {
  const [model, setModel] = useState(null);
  const [error, setError] = useState(null);
  const [note, setNote] = useState('');
  const [reading, setReading] = useState(false);
  const [kindId, setKindId] = useState('prop');
  const [height, setHeight] = useState('');
  const [tag, setTag] = useState('tree');
  const [intro, setIntro] = useState(() => !introSeen());
  const inStage = stageModels(objects);
  const slots = useMemo(() => slotCounts(objects), [objects]);
  const used = useMemo(() => shelfCounts(objects), [objects]);
  const choose = (next, kind = kindId) => { setModel(next); setError(null); setKindId(kind); setHeight(String(defaultHeight(next.info, kind))); if (next.tag) setTag(next.tag); };
  const onFiles = async list => {
    const picked = [...(list || [])];
    if (!picked.length) return;
    setNote(''); setError(null);
    if (picked.reduce((a, f) => a + f.size, 0) > MAX_TOTAL) { setModel(null); setError('選んだファイルが大きすぎます（全部で100MBまで）。モデルのファイルとその画像だけを選んでください。'); return; }
    setReading(true);
    try {
      const files = await Promise.all(picked.map(async f => ({ name: f.name, path: f.webkitRelativePath || f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
      const made = await filesToGlb(files);
      if (!made.ok) { setModel(null); setError(made.reason); return; }
      const info = readGlb(made.bytes);
      if (!info.ok) { setModel(null); setError(info.reason); return; }
      // (the bytes as a data: URL, so the model stays with the saved stage)
      choose({ url: glbDataUrl(made.bytes), name: made.name, info });
      setNote(made.note || '');
    } catch { setModel(null); setError('ファイルを読み込めませんでした。'); }
    finally { setReading(false); }
  };
  const fromStage = url => {
    const m = inStage.find(x => x.url === url);
    const info = m && readGlb(dataUrlBytes(m.url) || new Uint8Array());
    if (info?.ok) choose({ ...m, info });
  };
  const fromShelf = item => choose({ url: item.url, name: item.name, info: item.info, tag: item.tag, shelfId: item.id }, kindFor(item.tag));
  const closeIntro = () => { setIntro(false); markIntroSeen(); };
  const own = !!selected?.diorama?.userModel, looked = !!selected?.diorama?.userLook;
  const h = Number(height);
  const onShelf = model && shelf.some(i => i.url === model.url);
  return (
    <div className="deb-model" role="group" aria-label="自分のモデル">
      <div className="deb-model-head"><strong>📦 自分のモデル</strong>
        <span>
          {!intro && <button type="button" className="tbtn" onClick={() => setIntro(true)}>使い方</button>}
          <button type="button" className="tbtn" onClick={onClose} aria-label="閉じる">✕</button>
        </span>
      </div>
      {intro && <div className="deb-model-intro" role="note">
        <ul>
          <li>自分の3Dモデルを、ステージに置いたり、選んだ部品の見た目にしたりできます。</li>
          <li>「木」「家・建物」「岩」「街灯」「ベンチ」の札を付けて<b>棚</b>に入れると、どのステージでも使えます。生成の前に「棚のモデルを使う」を選ぶと、その種類の物が自分のモデルになります。「木を全部自分の木に」のように、あとから一度に入れ替えることもできます。</li>
          <li>見た目だけが変わり、ぶつかる所（当たり判定）は元のままです。</li>
          <li>使えるファイル：<b>.glb</b>・<b>.gltf</b>（.bin や画像と一緒に選ぶか、フォルダーごと）・<b>.obj</b>（.mtl と画像も一緒に）・<b>.fbx</b>。1つ25MBまで。棚には試しに使える見本（CC0）が入っています。</li>
        </ul>
        <button type="button" className="tbtn" onClick={closeIntro}>わかった</button>
      </div>}
      <div className="deb-model-row">
        <label className="tbtn deb-model-file">ファイルを選ぶ<input type="file" multiple accept={ACCEPT} aria-label="モデルのファイルを選ぶ（.glb・.gltf・.obj・.fbx と、その .bin・.mtl・画像）" disabled={busy || reading} onChange={e => { const f = e.target.files; onFiles(f); e.target.value = ''; }} /></label>
        <label className="tbtn deb-model-file">フォルダーを選ぶ<input type="file" webkitdirectory="" aria-label="モデルの入ったフォルダーを選ぶ（.gltf と .bin・画像が別のファイルの時）" disabled={busy || reading} onChange={e => { const f = e.target.files; onFiles(f); e.target.value = ''; }} /></label>
        {inStage.length > 0 && <select className="sel" value="" aria-label="このステージにあるモデル" onChange={e => fromStage(e.target.value)}>
          <option value="">このステージのモデル…</option>
          {inStage.map(m => <option key={m.url.slice(-40)} value={m.url}>{m.name}</option>)}
        </select>}
        {reading && <span className="deb-model-info">読み込んでいます…</span>}
      </div>
      {error && <div className="deb-model-err" role="alert">{error}</div>}
      {note && <div className="deb-model-info" role="status">{note}</div>}
      {model && <>
        <div className="deb-model-info">「{model.name}」 ファイルの大きさ {model.info.size.map(v => +v.toFixed(2)).join(' × ')}（幅×高さ×奥行き） ・ 三角形 {model.info.triangles.toLocaleString()} ・ {(model.info.bytes / 1048576).toFixed(1)}MB</div>
        <div className="deb-model-row">
          <label>何か <select className="sel" value={kindId} onChange={e => { setKindId(e.target.value); setHeight(String(defaultHeight(model.info, e.target.value))); }}>
            {MODEL_KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select></label>
          <label>高さ <input className="inp" type="number" min="0.1" max="60" step="0.1" value={height} onChange={e => setHeight(e.target.value)} style={{ width: 70 }} /> m</label>
          <button type="button" className="tbtn primary" disabled={busy || !(h > 0)} onClick={() => onPlace({ model, kindId, height: h })} title="空いた平らな場所に新しい部品として置きます（選んだ部品のそば）">＋ ステージに置く</button>
          <button type="button" className="tbtn" disabled={busy || !selected || own} onClick={() => onLook(model)} title="選んだ部品の見た目をこのモデルにします。当たり判定と検査はそのままです">選んだ部品の見た目にする</button>
        </div>
        {onShelfAdd && !onShelf && <div className="deb-model-row">
          <label>札 <select className="sel" value={tag} onChange={e => setTag(e.target.value)} aria-label="棚に入れる時の札">
            {SHELF_TAGS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select></label>
          <button type="button" className="tbtn" disabled={busy} onClick={() => onShelfAdd({ name: model.name, url: model.url, info: model.info, tag })} title="札を付けて棚に入れます。どのステージでも使え、生成でもその種類の物に使えます">棚に入れる</button>
        </div>}
      </>}
      {looked && <div className="deb-model-row"><span className="deb-model-info">選んだ部品は「{selected.diorama.userLook.name}」の見た目です。</span><button type="button" className="tbtn" disabled={busy} onClick={onRestore}>見た目を元に戻す</button></div>}
      {onShelfAdd && <div className="deb-shelf" role="group" aria-label="モデルの棚">
        <div className="deb-model-info"><b>棚</b>（ステージをまたいで使えます）{shelf.length === 0 && '：まだ何もありません。ファイルを選んで「棚に入れる」を押してください。'}</div>
        {shelf.map(item => {
          const n = slots[item.tag] || 0;
          return (
            <div className="deb-model-row deb-shelf-item" key={item.id}>
              <span className="deb-shelf-name" title={item.name}>{item.name}</span>
              <select className="sel" value={item.tag} aria-label={`「${item.name}」の札`} disabled={busy} onChange={e => onShelfTag(item.id, e.target.value)}>
                {SHELF_TAGS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
              <button type="button" className="tbtn" disabled={busy} onClick={() => fromShelf(item)} title="このモデルを置く・選んだ部品の見た目にする">選ぶ</button>
              <button type="button" className="tbtn primary" disabled={busy || !n} onClick={() => onReplaceAll(item)} title={n ? `ステージの「${shelfTag(item.tag)?.label}」${n}個の見た目をこのモデルにします（当たり判定はそのまま。元に戻せます）` : `このステージには入れ替えられる「${shelfTag(item.tag)?.label}」がありません`}>ステージの{shelfTag(item.tag)?.label}を全部これに{n ? `（${n}）` : ''}</button>
              <button type="button" className="tbtn danger" disabled={busy} onClick={() => onShelfDelete(item.id)} title="棚から外します（ステージに使ったモデルはそのまま残ります）">棚から外す</button>
            </div>
          );
        })}
        {SHELF_TAGS.some(t => used[t.id]) && <div className="deb-model-row">
          {SHELF_TAGS.filter(t => used[t.id]).map(t => <button key={t.id} type="button" className="tbtn" disabled={busy} onClick={() => onShelfRestore(t.id)} title={`自分のモデルにした「${t.label}」を、ステージの元の見た目に戻します`}>{t.label}を元に戻す（{used[t.id]}）</button>)}
        </div>}
      </div>}
      <div className="deb-model-note">何かを選ぶと、ぶつかり方が決まります（建物・岩などは箱、木は幹だけ、乗れる台は上に立てる、飾りは通り抜け）。モデルはステージの中に保存され、GLB出力にも入ります。棚のモデルで入れ替えた物は、元の物の当たり判定のままです。</div>
    </div>
  );
}
