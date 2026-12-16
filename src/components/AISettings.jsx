import { useEffect, useRef, useState } from 'react';
import { checkAIConnection, listGenerationModels, explainAIError, normalizeLocalUrl, saveSessionKey, getSessionStorage } from '../core/aiSettings';

import { MODEL_PROFILES, modelProfile, modelProfileKey, generationModelChoices } from '../core/modelProfiles';
import { AI_SETTINGS_TEXT, ownKeyInUseLine } from '../core/aiUsageText.js';

export default function AISettings({ mode, setMode, model, setModel, apiKey, setApiKey, environmentKey, localUrl, setLocalUrl, connection, setConnection, proxyLine = '', ownKeyLast4 = '', signedIn = false, onClose }) {
  const [visibleKey, setVisibleKey] = useState(false);
  const [remember, setRemember] = useState(() => {
    try { return !!sessionStorage.getItem('world-studio-api-key'); } catch { return false; }
  });
  const [urlDraft, setUrlDraft] = useState(localUrl);
  const [storageMessage, setStorageMessage] = useState('');
  const [models, setModels] = useState([]);
  const [listing, setListing] = useState(false);
  const [modelMessage, setModelMessage] = useState('');
  const request = useRef(null);
  const dialog = useRef(null);
  const checking = connection.status === 'checking';
  useEffect(() => () => { request.current?.abort(); request.current = null; }, []);
  const invalidate = () => {
    request.current?.abort();
    request.current = null;
    setListing(false);
    setConnection({ status: 'idle', message: '' });
  };
  const updateKey = value => {
    invalidate();
    setModels([]); setModelMessage('');
    setApiKey(value);
    if (!saveSessionKey(getSessionStorage(), value, remember)) setStorageMessage('ブラウザに保存できませんでした。この画面では利用できます。');
  };
  const loadModels = async () => {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    setListing(true); setModelMessage('利用できるモデルの情報を取得しています…');
    setConnection({ status: 'idle', message: '' });
    try {
      const available = await listGenerationModels({ key: apiKey.trim() || environmentKey, signal: controller.signal });
      if (request.current === controller) {
        setModels(available);
        setModelMessage(available.length ? 'Googleからモデル候補を取得しました。モデルを選び、接続を確認してください。実際の生成には別途利用枠が必要です。' : '文章生成用のモデル候補が見つかりませんでした。キーの利用権限を確認してください。');
      }
    } catch (error) { if (request.current === controller) setModelMessage(explainAIError(error)); }
    finally { clearTimeout(timeout); if (request.current === controller) setListing(false); }
  };
  const modelChoices = generationModelChoices(models, model);
  const check = async () => {
    if (mode === 'local') {
      try { setLocalUrl(normalizeLocalUrl(urlDraft)); } catch (error) { setConnection({ status: 'error', message: error.message }); return; }
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    setConnection({ status: 'checking', message: '接続を確認しています…' });
    try {
      const message = await checkAIConnection({ mode, key: apiKey.trim() || environmentKey, model, localUrl: urlDraft, signal: controller.signal });
      if (request.current === controller) setConnection({ status: 'success', message });
    } catch (error) {
      if (request.current === controller) setConnection({ status: 'error', message: explainAIError(error) });
    } finally { clearTimeout(timeout); }
  };
  const close = () => { request.current?.abort(); request.current = null; if (checking) setConnection({ status: 'idle', message: '' }); onClose(); };
  return <div className="size-preview-overlay" onKeyDown={event => {
    if (event.key === 'Escape') close();
    if (event.key === 'Tab') {
      const elements = [...dialog.current.querySelectorAll('button:not(:disabled), input, select, summary, a[href]')].filter(element => element.getClientRects().length);
      const first = elements[0], last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
  }}>
    <section ref={dialog} className="size-preview-dialog ai-settings" role="dialog" aria-modal="true" aria-labelledby="ai-settings-title">
      <header><div><h2 id="ai-settings-title">AI設定</h2><p>{AI_SETTINGS_TEXT.header}</p></div><button className="tbtn" onClick={close}>閉じる</button></header>
      <div className="ai-settings-body">
        {/* (2026-12-15, ch.80) the key registered on the my page, when the proxy will use it */}
        {ownKeyLast4 && <p className="model-note" role="note">{ownKeyInUseLine(ownKeyLast4)}</p>}
        <label>利用するAI<select className="sel" value={mode} autoFocus onChange={e => { invalidate(); setMode(e.target.value); }}><option value="gemini">Gemini（クラウド）</option><option value="local">自作AI（ローカル）</option></select></label>
        {mode === 'gemini' ? <>
          <label>生成モデル<select aria-label="生成モデル" className="sel" value={modelProfileKey(model)} onChange={e => { const chosen = MODEL_PROFILES.find(profile => profile.key === e.target.value); if (chosen) { invalidate(); setModel(chosen.id); } }}>{MODEL_PROFILES.map(profile => <option key={profile.key} value={profile.key}>{profile.label}</option>)}{!modelProfile(model) && <option value="custom">{model}（個別指定）</option>}</select></label>
          {modelProfile(model) && <p className="model-note" role="note">{modelProfile(model).note}</p>}
          <details><summary>モデルの詳細設定</summary>
          <label>使用するモデルID<select aria-label="モデルID" className="sel" value={model} onChange={e => { invalidate(); setModel(e.target.value); }}>{modelChoices.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
          <button type="button" className="tbtn" disabled={checking || listing || !(apiKey.trim() || environmentKey)} onClick={loadModels}>{listing ? 'モデル候補を確認中…' : '利用できるモデルを確認'}</button>
          {modelMessage && <p role="status">{modelMessage}</p>}
          </details>
          <label>{AI_SETTINGS_TEXT.pastedHeading}<input className="inp" type={visibleKey ? 'text' : 'password'} value={apiKey} autoComplete="off" spellCheck={false} onChange={e => updateKey(e.target.value)} placeholder="自分のAPIキーを貼り付け" /></label>
          {/* (ch.80) only a signed-in person has a my page to compare with */}
          {signedIn && <p>{AI_SETTINGS_TEXT.pastedFirst}</p>}
          {/* (2026-12-14, ch.79) the AI proxy: calls left when signed in, how to use it when not */}
          {proxyLine && <p className="model-note" role="note">{proxyLine}</p>}
          <div className="ai-settings-actions"><button className="tbtn" onClick={() => setVisibleKey(v => !v)}>{visibleKey ? 'キーを隠す' : 'キーを表示'}</button><button className="tbtn" onClick={() => { updateKey(''); setVisibleKey(false); }}>キーを削除</button><a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">APIキーを取得する ↗</a></div>
          <label className="checkline"><input type="checkbox" checked={remember} onChange={e => { setRemember(e.target.checked); setStorageMessage(saveSessionKey(getSessionStorage(), apiKey, e.target.checked) ? '' : 'このブラウザでは保存できません。'); }} />このタブでキーを一時保存する</label>
          <p>保存しない場合、再読み込みでキーは消えます。一時保存はこのブラウザのタブ内だけで、プロジェクトファイルには含めません。共有PCでは保存を解除し、キーを削除してください。</p>
          <p>キーは通信時にGoogleへ送信されます。生成は、ご自身のGoogle側の利用枠・料金設定に従います。</p>
          {environmentKey && !apiKey && <p>開発用の環境キーが設定されています。公開用ビルドではこのキーを使いません。</p>}
        </> : <>
          <p>「一文から作る」と場所の作り直しは、手元の読み取りで作ります（AIの呼び出し0回）。Geminiへは送りません。接続先はローカルAIの評価に使います。</p>
          <label>ローカルAIの接続先<input className="inp" value={urlDraft} onChange={e => { invalidate(); setUrlDraft(e.target.value); }} onBlur={() => {
            try { const value = normalizeLocalUrl(urlDraft); setLocalUrl(value); setUrlDraft(value); } catch (error) { setConnection({ status: 'error', message: error.message }); }
          }} placeholder="http://127.0.0.1:5000" /></label>
          <p>127.0.0.1は、このアプリを使っているPCを指します。他のPCで使う場合は、そのPCでAIサーバーを起動するか、アクセス可能な接続先を指定してください。</p>
        </>}
        {storageMessage && <p role="alert">{storageMessage}</p>}
        <div className="ai-settings-actions"><button className="btn b-blue" disabled={checking || listing || (mode === 'gemini' && !(apiKey.trim() || environmentKey))} onClick={check}>{checking ? '確認中…' : '接続を確認する'}</button><span>{mode === 'gemini' ? '文章生成をせず、モデル情報だけ確認します。' : 'サーバーの状態を確認します。'}</span></div>
        <p role={connection.status === 'error' ? 'alert' : 'status'} aria-live="polite" className={`ai-connection ${connection.status}`}>{connection.message || (mode === 'gemini' && !(apiKey.trim() || environmentKey) ? (ownKeyLast4 ? AI_SETTINGS_TEXT.ownKeyStatus : 'APIキーを入力してください。') : '接続はまだ確認していません。')}</p>
      </div>
    </section>
  </div>;
}
