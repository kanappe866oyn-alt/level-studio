import React, { useMemo, useState } from 'react';
import { connectionFloors, sceneSignature } from '../core/stairConnection.js';

// 「階段でつなぐ」: 下側と上側の接続先を選び、配置案を3Dで見て、確定する。
// AIがJSONで指定する接続（connections）と同じ配置処理・同じ歩行検査を通る（core/stairConnection.js）。
const SHAPES = [['auto', '自動'], ['straight', 'まっすぐ'], ['switchback', '踊り場をはさむ折り返し']];
const SIDES = [['', '自動（到着点に向く辺）'], ['+x', '東（+X）へ出る'], ['-x', '西（-X）へ出る'], ['+z', '南（+Z）へ出る'], ['-z', '北（-Z）へ出る']];

export default function ConnectionPanel({ objects, selectedIds, preview, onPreview, onConfirm, onCancel, onRemove, disabled }) {
  const floors = useMemo(() => connectionFloors(objects), [objects]);
  const [pickedFrom, setFromId] = useState('');
  const [pickedTo, setToId] = useState('');
  const [shape, setShape] = useState('auto');
  const [side, setSide] = useState('');
  const [width, setWidth] = useState('');
  // a floor that was deleted since it was picked counts as not picked
  const fromId = floors.some(f => f.id === pickedFrom) ? pickedFrom : '', toId = floors.some(f => f.id === pickedTo) ? pickedTo : '';
  const selected = selectedIds[selectedIds.length - 1];
  const selectedConnection = objects.find(o => o.id === selected)?.connection;
  const label = f => f.building ? f.name : `${f.name}（${f.top === null ? '地形' : `高さ${f.top.toFixed(2)}m`}）`;
  const spec = { kind: 'stairs', fromId, toId, shape, ...(side ? { side } : {}), ...(Number(width) > 0 ? { width: Number(width) } : {}) };
  const stale = preview && preview.signature !== sceneSignature(objects);
  const plan = preview?.plan;
  return (
    <details className="cblock" open data-testid="connection-panel" style={{ margin: '8px 10px' }}>
      <summary><strong className="lbl accent">🪜 階段でつなぐ</strong></summary>
      <p className="mini-note">下側と上側の床を選ぶと、座標・向き・長さ・段数を実際の床の高さから計算します。確定すると通常の物体になり、選択・移動・XYZ編集ができます。</p>
      <label className="lbl">下側の接続先（登り始める床）
        <select className="sel" aria-label="下側の接続先" value={fromId} onChange={e => setFromId(e.target.value)}>
          <option value="">選んでください</option>
          {floors.filter(f => !f.building).map(f => <option key={f.id} value={f.id}>{label(f)}</option>)}
        </select>
      </label>
      <label className="lbl">上側の接続先（着く床）
        <select className="sel" aria-label="上側の接続先" value={toId} onChange={e => setToId(e.target.value)}>
          <option value="">選んでください</option>
          {floors.filter(f => f.canBeUpper && f.id !== fromId).map(f => <option key={f.id} value={f.id}>{label(f)}</option>)}
        </select>
      </label>
      {selected && <div style={{ display: 'flex', gap: 6, margin: '4px 0' }}>
        <button type="button" className="btn b-gray" disabled={!floors.some(f => f.id === selected)} onClick={() => setFromId(selected)}>選択中を下側に</button>
        <button type="button" className="btn b-gray" disabled={!floors.some(f => f.id === selected && f.canBeUpper)} onClick={() => setToId(selected)}>選択中を上側に</button>
      </div>}
      <label className="lbl">形
        <select className="sel" aria-label="階段の形" value={shape} onChange={e => setShape(e.target.value)}>{SHAPES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      </label>
      <label className="lbl">出る向き
        <select className="sel" aria-label="階段が上側の床から出る向き" value={side} onChange={e => setSide(e.target.value)}>{SIDES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      </label>
      <label className="lbl">幅（m・空欄で2m）
        <input className="inp" type="number" min="0.9" max="8" step="0.1" aria-label="階段の幅" value={width} onChange={e => setWidth(e.target.value)} />
      </label>
      <button type="button" className="btn b-teal full" disabled={disabled || !fromId || !toId} onClick={() => onPreview(spec)}>配置案を見る</button>
      {plan && (
        <div data-testid="connection-result" style={{ marginTop: 8 }}>
          {plan.ok && !plan.noStairNeeded ? (
            <>
              <div className="mini-note" style={{ fontWeight: 'bold' }}>
                {plan.summary.shape === 'switchback' ? '踊り場をはさむ折り返し階段' : 'まっすぐな階段'}：高さ{plan.summary.rise}m・{plan.summary.steps}段・幅{plan.summary.width}m{plan.summary.landing ? `・踊り場${plan.summary.landing.size[0]}×${plan.summary.landing.size[2]}m` : ''}
              </div>
              <ul className="mini-note" style={{ paddingLeft: 16, margin: '4px 0' }}>
                {plan.checks.map(c => <li key={c.id} style={{ color: c.passed ? 'inherit' : c.advisory ? '#d4a017' : '#e07a5f' }}>{c.passed ? '✔' : c.advisory ? '△' : '✖'} {c.label}：{c.detail}</li>)}
              </ul>
              {plan.issues.map(t => <div key={t} className="mini-note" style={{ color: '#e07a5f' }}>{t}</div>)}
              {stale && <div className="mini-note" style={{ color: '#e07a5f' }}>配置案を作った後でマップが変わりました。もう一度「配置案を見る」を押してください。</div>}
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn b-green" disabled={disabled || stale || !plan.passed} onClick={onConfirm}>この案で確定</button>
                <button type="button" className="btn b-gray" onClick={onCancel}>やめる</button>
              </div>
              {!plan.passed && <div className="mini-note" style={{ color: '#e07a5f' }}>満たせない項目があるため確定できません。接続先・形・向きを変えてください。</div>}
            </>
          ) : (
            <>
              {plan.issues.map(t => <div key={t} className="mini-note" style={{ color: '#e07a5f' }}>{t}</div>)}
              <button type="button" className="btn b-gray" onClick={onCancel}>閉じる</button>
            </>
          )}
        </div>
      )}
      {selectedConnection && <button type="button" className="btn b-red full" style={{ marginTop: 8 }} disabled={disabled} onClick={() => onRemove(selectedConnection.id)}>選択中の階段（{selectedConnection.id}）を一式削除</button>}
    </details>
  );
}
