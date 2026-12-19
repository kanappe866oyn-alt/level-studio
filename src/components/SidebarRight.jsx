// src/components/SidebarRight.jsx
import React from 'react';
import { SEMANTIC_PREFABS, clamp } from '../core/rules';
import { supportsBuildingColors } from '../core/buildingAppearance.js';
// (2026-12-18 final UI round) the role choice in Japanese, not the internal keys
const ROLE_LABELS = {landform:'地形',terrain:'地面',ground:'床面',platform:'足場',slope:'坂',cliff:'崖',pit:'穴',wall:'壁',room:'部屋',corridor:'通路',door:'扉',window:'窓',boundary:'外周の柵',cover:'遮蔽物',tower:'塔',path:'道',climb:'登れる所',bridge:'橋',spawn:'スタート',checkpoint:'チェックポイント',goal:'ゴール',exit:'出口',objective:'目的地',trap:'罠',hazard:'危険',switch:'スイッチ',key:'鍵',barrier:'柵',moving_platform:'動く足場',fragile:'崩れる足場',water:'水',lava:'溶岩',tree:'木',rock:'岩',plant:'植物',vehicle:'乗り物',ball:'ボール',paper:'紙',light:'明かり',landmark:'目印',bounce:'バネ',building:'建物',prop:'小物'};
import { getModelInfo } from '../core/modelLibrary.js';
import ConnectionPanel from './ConnectionPanel.jsx';
import { WATER_KINDS, waterKind } from '../core/water.js';

export default function SidebarRight({
  isOpen, setIsOpen,
  selectedObj,
  handleStringChangeDirect,
  handleCustomModelUpload,
  handleCommit,
  handleNumericChangeDirect,
  handleDuplicate,
  handleRemove,
  handleClear,
  objects = [], selectedIds = [], connectionPreview = null, onConnectionPreview, onConnectionConfirm, onConnectionCancel, onConnectionRemove, connectionDisabled = false,
  diorama = null // { onCommit } on a diorama stage: the piece's name, position and turn only (the operations are on the edit bar)
}) {
  return (
    <div className={`sidebar-wrapper right-wrapper ${isOpen ? 'is-open' : ''}`}>
      {/* 開閉トグルボタン */}
      <button type="button" className="sidebar-toggle right" aria-controls="inspector-panel" aria-expanded={isOpen} aria-label={isOpen ? '右サイドバーを閉じる' : '右サイドバーを開く'} title={isOpen ? '右サイドバーを閉じる' : '右サイドバーを開く'} onClick={() => setIsOpen(!isOpen)}>
        {isOpen ? '▶' : '◀'}
      </button>

      <div id="inspector-panel" className={`sidebar right ${isOpen ? '' : 'closed'}`} inert={!isOpen}>
        <div className="sidebar-inner">
          <div className="panel-title">選んだ部品</div>
          {selectedObj && diorama && selectedObj.role === 'diorama' ? (
            <div className="insp">
              <div>
                <strong className="lbl">部品</strong>
                <div className="insp-title">{selectedObj.diorama?.title || selectedObj.name}</div>
              </div>
              <div>
                <strong className="lbl">位置（m）</strong>
                <div className="xyz">
                  {[0, 1, 2].map(a => <input key={a} type="number" className="inp" step="0.5" aria-label={['X', 'Y', 'Z'][a]} value={selectedObj.pos[a]} onChange={(e) => handleNumericChangeDirect('pos', a, e.target.value)} onBlur={diorama.onCommit} onKeyDown={(e) => e.key === 'Enter' && diorama.onCommit()} />)}
                </div>
              </div>
              <div>
                {/* (2026-12-18 final UI round) degrees on screen, radians kept in the data */}
                <strong className="lbl">向き（度）</strong>
                <input type="number" className="inp" step="15" value={Math.round((selectedObj.rot?.[1] || 0) * 1800 / Math.PI) / 10} onChange={(e) => handleNumericChangeDirect('rot', 1, e.target.value === '' ? '' : String(Number(e.target.value) * Math.PI / 180))} onBlur={diorama.onCommit} onKeyDown={(e) => e.key === 'Enter' && diorama.onCommit()} />
              </div>
            </div>
          ) : selectedObj ? (
            <div className="insp">
              <div>
                <strong className="lbl">ID</strong>
                <input type="text" className="inp" value={selectedObj.id} readOnly />
              </div>
              <div>
                <strong className="lbl">名前</strong>
                <input type="text" className="inp" value={selectedObj.name} onChange={(e) => handleStringChangeDirect('name', e.target.value)} onBlur={handleCommit} onKeyDown={(e) => e.key === 'Enter' && handleCommit()} />
              </div>

              {/* 🎨 カラーパレット */}
              {(() => {
                const buildingColors = supportsBuildingColors(selectedObj);
                const colorCount = buildingColors ? 3 : selectedObj.role === 'landform' ? 2 : (selectedObj.detectedColorCount !== undefined ? selectedObj.detectedColorCount : 1);
                if (colorCount >= 4 || colorCount === 0) return null;

                return (
                  <div className="cblock">
                    <strong className="lbl">色</strong>
                    <div className="mini-note" style={{ color: selectedObj.color ? 'var(--accent)' : 'var(--text-dim)', fontWeight: 'bold', marginBottom: '8px' }}>
                      {selectedObj.color ? "色を変えています" : "元の色です"}
                    </div>
                    {colorCount >= 1 && (
                      <div className="crow">
                        <span className="clabel">{buildingColors ? '外壁' : '色1'}</span>
                        <input
                          type="color"
                          value={selectedObj.color || (['ground', 'wall'].includes(selectedObj.role) ? "#ffffff" : SEMANTIC_PREFABS[selectedObj.role]?.color) || "#ffffff"}
                          onChange={(e) => handleStringChangeDirect('color', e.target.value)}
                        />
                        {selectedObj.color && <button className="btn b-red" onClick={() => handleStringChangeDirect('color', null)}>戻す</button>}
                      </div>
                    )}
                    {colorCount >= 2 && (
                      <div className="crow">
                        <span className="clabel">{buildingColors ? '屋根' : '色2'}</span>
                        <input type="color" value={selectedObj.color2 || "#ffffff"} onChange={(e) => handleStringChangeDirect('color2', e.target.value)} />
                        {selectedObj.color2 && <button className="btn b-red" onClick={() => handleStringChangeDirect('color2', null)}>戻す</button>}
                      </div>
                    )}
                    {colorCount >= 3 && (
                      <div className="crow">
                        <span className="clabel">{buildingColors ? '基壇・縁取り' : '色3'}</span>
                        <input type="color" value={selectedObj.color3 || "#ffffff"} onChange={(e) => handleStringChangeDirect('color3', e.target.value)} />
                        {selectedObj.color3 && <button className="btn b-red" onClick={() => handleStringChangeDirect('color3', null)}>戻す</button>}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div>
                <strong className="lbl accent">役割</strong>
                <select className="sel" value={selectedObj.role} onChange={(e) => handleStringChangeDirect('role', e.target.value)} style={{ borderColor: 'var(--accent)', fontWeight: 'bold' }}>
                  {Object.keys(SEMANTIC_PREFABS).map(r => <option key={r} value={r}>{ROLE_LABELS[r] || r}</option>)}
                </select>
              </div>

              {selectedObj.role === 'water' && <label className="lbl">水の種類
                <select className="sel" aria-label="水の種類" value={waterKind(selectedObj.waterKind)} onChange={e => handleStringChangeDirect('waterKind', e.target.value)} onBlur={handleCommit}>
                  {Object.entries(WATER_KINDS).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
                </select>
                <span className="mini-note">この版では、どの種類も落ちると直前の地点から再開します。</span>
              </label>}
              {selectedObj.role === 'landform' && !selectedObj.customModelUrl && (
                <div className="cblock">
                  <strong className="lbl">地形の輪郭と起伏</strong>
                  <label className="checkline"><input type="checkbox" checked={!!selectedObj.terrainProfile} onChange={e => handleStringChangeDirect('terrainProfile', e.target.checked ? { seed: 17, relief: 0.6, edgeRoughness: 0.08 } : undefined)} />自然な地形にする</label>
                  {selectedObj.terrainProfile?.surfaceGrid && <p className="mini-note">経路の高さに合わせて作った裾と谷です。移動・拡縮すると通路との関係が変わるため、変更後に歩行を確認してください。</p>}
                  {selectedObj.terrainProfile && !selectedObj.terrainProfile.surfaceGrid && [['seed', '形の番号', 65535, 1], ['relief', '起伏（m）', 1.2, 0.1], ['edgeRoughness', '崖の輪郭変化', 0.12, 0.01], ['outerInset', '外縁の絞り込み', 0.24, 0.01]].map(([key, label, max, step]) => (
                    <label className="lbl" key={key}>{label}<input className="inp" type="number" aria-label={label} min="0" max={max} step={step} value={selectedObj.terrainProfile[key] ?? 0} onChange={e => {
                      const value = Number(e.target.value);
                      if (!Number.isFinite(value)) return;
                      handleStringChangeDirect('terrainProfile', { ...selectedObj.terrainProfile, [key]: key === 'seed' ? Math.round(clamp(value, 0, max)) : clamp(value, 0, max) });
                    }} /></label>
                  ))}
                  <p className="mini-note">階段と橋の接続部は平坦に保ちます。地形上に接地している木・岩も高さに合わせます。</p>
                    <p className="mini-note">外縁の絞り込みで地形の広さを変えられます。輪郭を変更した後は、岩や植生が岸からはみ出していないか確認してください。</p>
                    {selectedObj.terrainProfile?.shoreline && <p className="mini-note">川に沿った岸辺です。起伏や色を変更しても岸の曲線を保持します。地形を個別に移動・拡縮すると川との接続も変わります。</p>}
                </div>
              )}
                {selectedObj.role === 'water' && selectedObj.riverProfile && !selectedObj.customModelUrl && <div className="cblock"><strong className="lbl">曲がる川</strong><p className="mini-note">水面と水に入った判定は同じ流路を使います。川幅や曲がり幅を変えて全体を作り直す場合は、自然地形の生成で指定してください。</p></div>}

              <div>
                <strong className="lbl orange">3Dモデル</strong>
                {selectedObj.role === 'prop' ? <select className="sel" aria-label="小物の3Dモデル" value={selectedObj.spatialAppearance?.moduleId === 'direct_generation' ? '' : selectedObj.variant || 1} onChange={e => handleStringChangeDirect('variant', Number(e.target.value))} onBlur={handleCommit}>
                  <option value="" disabled>形状から生成した部材</option>
                  {Array.from({ length: SEMANTIC_PREFABS.prop.variants }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}：{getModelInfo('prop', i + 1)?.label || (i === 0 ? '既存の本棚' : '本')}</option>)}
                </select> : <input type="number" className="inp" min="1" max={SEMANTIC_PREFABS[selectedObj.role]?.variants || 1} value={selectedObj.variant || 1} onChange={(e) => { let val = parseInt(e.target.value) || 1; val = clamp(val, 1, SEMANTIC_PREFABS[selectedObj.role]?.variants || 1); handleStringChangeDirect('variant', val); }} onBlur={handleCommit} onKeyDown={(e) => e.key === 'Enter' && handleCommit()} style={{ borderColor: 'var(--warn)', fontWeight: 'bold' }} />}
                <div className="mini-note">{getModelInfo(selectedObj.role, selectedObj.variant)?.label || ''} ／ 全 {SEMANTIC_PREFABS[selectedObj.role]?.variants || 1} 種類</div>

                <div style={{ marginTop: '8px' }}>
                  <strong className="lbl green">Material (見た目・テクスチャ番号)</strong>
                  <input type="number" className="inp" min={SEMANTIC_PREFABS[selectedObj.role]?.hasModel ? 0 : 1} max={SEMANTIC_PREFABS[selectedObj.role]?.materials || 1} value={selectedObj.material ?? 1} onChange={(e) => { const parsed = Number.parseInt(e.target.value); const val = clamp(Number.isFinite(parsed) ? parsed : 1, SEMANTIC_PREFABS[selectedObj.role]?.hasModel ? 0 : 1, SEMANTIC_PREFABS[selectedObj.role]?.materials || 1); handleStringChangeDirect('material', val); }} onBlur={handleCommit} onKeyDown={(e) => e.key === 'Enter' && handleCommit()} style={{ borderColor: 'var(--ok)', fontWeight: 'bold' }} />
                  <div className="mini-note">※全 {SEMANTIC_PREFABS[selectedObj.role]?.materials || 1} 種類</div>
                  {SEMANTIC_PREFABS[selectedObj.role]?.hasModel && <div className="mini-note">0はモデル本来の見た目です。</div>}
                </div>

                <div className="cblock" style={{ marginTop: '8px' }}>
                  <strong className="lbl green">🌟 オリジナルモデル (.glb)</strong>
                  <input type="file" accept=".glb" onChange={(e) => { const file = e.target.files[0]; e.target.value = ''; if (file) handleCustomModelUpload(selectedObj.id, file); }} style={{ fontSize: '11px', width: '100%', cursor: 'pointer', color: 'var(--text-dim)' }} />
                  {selectedObj.customModelUrl && (
                    <button className="btn b-red full" onClick={() => handleStringChangeDirect('customModelUrl', null)} style={{ marginTop: '6px' }}>❌ カスタムモデルを解除</button>
                  )}
                </div>
              </div>

              {selectedObj.type !== 'spline' && (
                <>
                  <div>
                    <strong className="lbl">位置（m）</strong>
                    <div className="xyz">
                      <input type="number" className="inp" step="0.5" value={selectedObj.pos[0]} onChange={(e) => handleNumericChangeDirect('pos', 0, e.target.value)} onBlur={handleCommit} onKeyDown={(e) => e.key === 'Enter' && handleCommit()} />
                      <input type="number" className="inp" step="0.5" value={selectedObj.pos[1]} onChange={(e) => handleNumericChangeDirect('pos', 1, e.target.value)} onBlur={handleCommit} onKeyDown={(e) => e.key === 'Enter' && handleCommit()} />
                      <input type="number" className="inp" step="0.5" value={selectedObj.pos[2]} onChange={(e) => handleNumericChangeDirect('pos', 2, e.target.value)} onBlur={handleCommit} onKeyDown={(e) => e.key === 'Enter' && handleCommit()} />
                    </div>
                  </div>
                  <div>
                    <strong className="lbl">向き（度）</strong>
                    <div className="xyz">
                      <input type="number" className="inp" step="15" value={Math.round((selectedObj.rot[0] || 0) * 1800 / Math.PI) / 10} onChange={(e) => handleNumericChangeDirect('rot', 0, e.target.value === '' ? '' : String(Number(e.target.value) * Math.PI / 180))} onBlur={handleCommit} onKeyDown={(e) => e.key === 'Enter' && handleCommit()} />
                      <input type="number" className="inp" step="15" value={Math.round((selectedObj.rot[1] || 0) * 1800 / Math.PI) / 10} onChange={(e) => handleNumericChangeDirect('rot', 1, e.target.value === '' ? '' : String(Number(e.target.value) * Math.PI / 180))} onBlur={handleCommit} onKeyDown={(e) => e.key === 'Enter' && handleCommit()} />
                      <input type="number" className="inp" step="15" value={Math.round((selectedObj.rot[2] || 0) * 1800 / Math.PI) / 10} onChange={(e) => handleNumericChangeDirect('rot', 2, e.target.value === '' ? '' : String(Number(e.target.value) * Math.PI / 180))} onBlur={handleCommit} onKeyDown={(e) => e.key === 'Enter' && handleCommit()} />
                    </div>
                  </div>
                  <div>
                    <strong className="lbl">大きさ（m）</strong>
                    <div className="xyz">
                      <input type="number" className="inp" step="0.5" value={selectedObj.size[0]} onChange={(e) => handleNumericChangeDirect('size', 0, e.target.value)} onBlur={handleCommit} onKeyDown={(e) => e.key === 'Enter' && handleCommit()} />
                      <input type="number" className="inp" step="0.5" value={selectedObj.size[1]} onChange={(e) => handleNumericChangeDirect('size', 1, e.target.value)} onBlur={handleCommit} onKeyDown={(e) => e.key === 'Enter' && handleCommit()} />
                      <input type="number" className="inp" step="0.5" value={selectedObj.size[2]} onChange={(e) => handleNumericChangeDirect('size', 2, e.target.value)} onBlur={handleCommit} onKeyDown={(e) => e.key === 'Enter' && handleCommit()} />
                    </div>
                  </div>
                </>
              )}
              <hr className="hr" />
              <button className="btn" onClick={handleDuplicate}>複製</button>
              <button className="btn b-red" onClick={handleRemove}>削除</button>
            </div>
          ) : (<div className="insp-empty"><strong>部品を選んでください</strong>ステージの上か、左の「ステージの部品」で押すと、ここに位置や大きさが出ます。</div>)}
          {onConnectionPreview && !diorama && <ConnectionPanel objects={objects} selectedIds={selectedIds} preview={connectionPreview} onPreview={onConnectionPreview} onConfirm={onConnectionConfirm} onCancel={onConnectionCancel} onRemove={onConnectionRemove} disabled={connectionDisabled} />}
          <button className="btn ls-danger ls-clear" onClick={handleClear} title="置いた物をすべて消します（確かめてから消します）">更地にする</button>
        </div>
      </div>
    </div>
  );
}
