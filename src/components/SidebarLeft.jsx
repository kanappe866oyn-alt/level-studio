// src/components/SidebarLeft.jsx
import { partGroups } from '../core/partGroups.js';
import React from 'react';
import { SEMANTIC_PREFABS } from '../core/rules';
import RationalePanel from './RationalePanel';

// Hierarchy tags on a diorama stage: only pieces with a role in play get one, in Japanese (almost every piece is a
// plain "diorama" piece, which gets none). Old saves keep the role names as before.
const ROLE_NAMES = { spawn: 'スタート', goal: 'ゴール', checkpoint: 'チェックポイント', wall: '壁', floor: '床', ground: '地面', platform: '足場', water: '水', building: '建物', tree: '木', rock: '岩', prop: '小物', door: '扉', window: '窓', bridge: '橋', path: '道', stair: '階段', hazard: '危険', cover: '遮蔽物', tower: '塔' };
const DIORAMA_ROLE_LABELS = { spawn: 'スタート', checkpoint: 'チェックポイント', goal: 'ゴール', hazard: '危険', platform: '足場', door: '扉', water: '水', wall: '壁', floor: '床', stair: '階段' };

export default function SidebarLeft({
  isOpen, setIsOpen,
  logs, setLogs,
  handleUndo, handleRedo,
  historyStep, historyLength,
  objects,
  selectedIds, setSelectedIds, setEditorMode,
  evaluation, collisions, collisionPairs = [], navigation,
  handleAIEvaluation, isEvaluating, aiReview,
  showDummy, setShowDummy,
  handleDownloadCSV,
  designRationale, // RationalePanel用に受け取る
  spatialRecheck, spatialRecheckStale, onSpatialRecheck, onTerrainJoinRepair, spatialChecking, spatialCheckDisabled, onSpatialProblem, coverProposal, routeDisplay,
  onOpenSizePreview, onCancelSpatialCheck,
  showDummyToggle = true, // false on a generated stage: test play starts from its start point, the model is not used there
  dioramaMode = false // true unless an old-generator stage is open: the diorama has its own checks, so the old panels are hidden
}) {
  const InspectionWrapper = onSpatialRecheck ? 'details' : 'div';
  return (
    <div className={`sidebar-wrapper left-wrapper ${isOpen ? 'is-open' : ''}`}>
      <div id="hierarchy-panel" className={`sidebar left ${isOpen ? '' : 'closed'}`} inert={!isOpen}>
        <div className={`sidebar-inner ${dioramaMode ? 'list-grows' : ''}`}>
          <div className="panel-title">ステージの部品<small>押すと、その部品を選びます</small></div>
          {!dioramaMode && <div className="block">
            <button className="btn b-blue full" onClick={onOpenSizePreview}>モデルのサイズ確認</button>
          </div>}
          <div className="block ls-history">
            <button className="btn grow" onClick={handleUndo} disabled={historyStep === 0} title="ひとつ前に戻す（Ctrl+Z）">元に戻す</button>
            <button className="btn grow" onClick={handleRedo} disabled={historyStep === historyLength - 1} title="戻したものをやり直す（Ctrl+Y）">やり直す</button>
          </div>

          <div className="h-list">
            {/* (2026-12-18 final UI round) a building's many rooms, floors and furniture fold under its name
                (「カフェ（16）」), so the list stays short; the group opens when one of its parts is selected */}
            {partGroups(objects, dioramaMode).map(group => {
              const item = obj => (
                <div
                  key={obj.id}
                  className={`h-item ${selectedIds.includes(obj.id) ? 'on' : ''}`}
                  onClick={() => { setEditorMode('transform'); setSelectedIds([obj.id]); }}
                >
                  <span className="h-name">{group.name ? obj.name.slice(group.name.length + 1) : obj.name}</span>
                  {dioramaMode ? DIORAMA_ROLE_LABELS[obj.role] && <span className="chip" style={{ background: SEMANTIC_PREFABS[obj.role]?.color || '#888' }}>{DIORAMA_ROLE_LABELS[obj.role]}</span>
                    : <span className="chip" style={{ background: SEMANTIC_PREFABS[obj.role]?.color || '#888' }}>{ROLE_NAMES[obj.role] || obj.role}</span>}
                </div>
              );
              if (!group.name) return group.items.map(item);
              const open = group.items.some(o => selectedIds.includes(o.id));
              return <details key={`g-${group.items[0].id}`} className="h-group" open={open || undefined}>
                <summary className="h-item"><span className="h-name">{group.name}（{group.items.length}）</span></summary>
                {group.items.map(item)}
              </details>;
            })}
          </div>

          {/* ★ 設計理由パネルを左サイドバーに組み込み、見やすくしました */}
          {!dioramaMode && <>
          <div className="block">
            <RationalePanel designRationale={designRationale} requestText={logs.promptHistory?.at(-1)||''} spatialRecheck={spatialRecheck} spatialRecheckStale={spatialRecheckStale} onSpatialRecheck={onSpatialRecheck} onTerrainJoinRepair={onTerrainJoinRepair} spatialChecking={spatialChecking} spatialCheckDisabled={spatialCheckDisabled} onSpatialProblem={onSpatialProblem} coverProposal={coverProposal} routeDisplay={routeDisplay} onCancelSpatialCheck={onCancelSpatialCheck} />
          </div>

          <InspectionWrapper className="inspection-details">
          {onSpatialRecheck && <>
            <summary>補助的な簡易検査</summary>
            <p>立体ステージの経路と視線は「マップの確認」で調べます。以下の重なり数には、壁・手すり・柱の接続も含まれます。</p>
          </>}
          <div className="block">
            <strong className="block-title">重なりの目安</strong>
            <div className="kv">
              <span>重なりランク:</span>
              <span className="rank-num" style={{ color: evaluation.color }}>{evaluation.rank}</span>
            </div>
            <div className={collisions > 0 ? 'bad-text' : 'ok-text'} style={{ marginTop: '2px', fontSize: '11px' }}>
              {collisions > 0 ? `⚠️ 重なり候補: ${collisions}箇所` : "✅ 重なり候補なし"}
            </div>
            <p style={{ fontSize: '11px' }}>意図した接続も含む簡易判定です。ステージ全体の品質を表す点数ではありません。</p>
            {collisionPairs.length>0&&<details>
              <summary style={{cursor:'pointer',fontSize:'12px'}}>重なり候補を確認</summary>
              <p style={{fontSize:'11px'}}>選ぶと、該当する2つを強調表示します。</p>
              {collisionPairs.slice(0,20).map((pair,i)=><button key={pair.ids.join(':')} type="button" className="btn full" style={{marginTop:'5px',textAlign:'left',whiteSpace:'normal',fontSize:'11px'}} onClick={()=>{setEditorMode('transform');setSelectedIds(pair.ids);}}>{i+1}. {pair.names.join(' / ')}</button>)}
              {collisionPairs.length>20&&<p style={{fontSize:'11px'}}>先頭20件を表示しています。ほか{collisionPairs.length-20}件あります。</p>}
            </details>}
          </div>
          <div className="block">
            <strong className="block-title">上下階と歩行経路</strong>
            <p>床の高さ: {navigation?.levels || 0}層</p>
            <p className={navigation?.status === 'warning' ? 'bad-text' : ''}>{({ checked: '経路確認済み（簡易判定）', warning: '接続を確認してください', unavailable: 'スタートと床を配置すると検証できます', 'no-targets': 'ゴール等を配置すると経路を検証できます', limited: '検証範囲を超えています' })[navigation?.status]}</p>
            {navigation?.issues.map((issue, i) => <p key={i} className="bad-text" style={{ fontSize: '11px' }}>{issue}</p>)}
            {navigation?.notes.map((note, i) => <p key={i} style={{ fontSize: '11px' }}>{note}</p>)}
            <p style={{ fontSize: '11px' }}>幅0.7m・身長1.8m、段差0.6mまでの歩行を0.5m間隔で検証します。細い経路やモデル形状はテストプレイでも確認してください。</p>
          </div>

          </InspectionWrapper>
          </>}

          {!dioramaMode && <div className="block">
            <strong className="block-title">🧠 AI プレイアビリティ評価</strong>
            <button className="btn b-blue full" onClick={handleAIEvaluation} disabled={isEvaluating || objects.length === 0}>
              {isEvaluating ? "評価中..." : "🤖 現在のマップをAIに採点させる"}
            </button>

            {aiReview && (
              <div className="review-card">
                <div className="review-score" style={{ color: aiReview.score >= 80 ? 'var(--ok)' : aiReview.score >= 60 ? 'var(--warn)' : 'var(--danger)' }}>
                  {aiReview.score} / 100 点
                </div>
                <p style={{ margin: '0 0 10px 0' }}>{aiReview.comment}</p>

                <strong className="ok-text">👍 良い点:</strong>
                <ul className="r-ul" style={{ margin: '2px 0 10px 0' }}>
                  {aiReview.strengths.map((s, i) => <li key={i}>{s}</li>)}
                </ul>

                <strong className="bad-text">🛠️ 改善点:</strong>
                <ul className="r-ul" style={{ margin: '2px 0 0 0' }}>
                  {aiReview.improvements.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
            )}
          </div>}

          {showDummyToggle && <div className="block">
            <label className="checkline wrap" style={{ color: 'var(--accent)' }} title="人の大きさの目安になるモデルを表示します">
              <input
                type="checkbox"
                checked={showDummy}
                onChange={(e) => setShowDummy(e.target.checked)}
              />
              人型モデル（大きさの目安）
            </label>
          </div>}

          {/* (docs chapter 64) the research record sits together at the bottom: participant ID, counts, CSV */}
          <div className="block ls-research">
            <label className="block-title" htmlFor="ls-participant-id">研究用の記録（参加者ID）</label>
            <input
              id="ls-participant-id"
              type="text"
              className="inp"
              value={logs.participantId}
              onChange={(e) => setLogs({...logs, participantId: e.target.value})}
            />
            <div className="kv">
              <span title="生成した回数（手元の読み取りと「別の配置で作る」も含む）と、そのうちAIに読み取りを頼んだ回数">生成: {logs.aiGenerateCount} 回・AI: {logs.aiCallCount || 0} 回</span>
              <span>修正: {logs.manualEditCount} 回</span>
            </div>
            <button className="btn full" onClick={handleDownloadCSV} style={{ marginTop: '8px' }}>CSV出力（スコア付き）</button>
          </div>
        </div>
      </div>
      
      {/* 開閉トグルボタン */}
      <button type="button" className="sidebar-toggle left" aria-controls="hierarchy-panel" aria-expanded={isOpen} aria-label={isOpen ? '左サイドバーを閉じる' : '左サイドバーを開く'} title={isOpen ? '左サイドバーを閉じる' : '左サイドバーを開く'} onClick={() => setIsOpen(!isOpen)}>
        {isOpen ? '◀' : '▶'}
      </button>
    </div>
  );
}
