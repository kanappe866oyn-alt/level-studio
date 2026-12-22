// (2026-12-22) 「学内に公開」 from the editor's その他の操作: (先に保存してください) → nickname (only when there is none yet)
// → confirm → the editor takes the picture and sends (onPublish) → 「公開しました。」. Words in playOnly.js (PUBLISH_TEXT).
import { useEffect, useId, useRef, useState } from 'react';
import { GALLERY_MESSAGES, galleryMessageFor } from '../core/galleryCloud.js';
import { PUBLISH_TEXT as T, checkNickname, publishConfirmText } from './playOnly.js';
import '../cloudStages.css';

const errorText = code => (code === 'not_school' ? GALLERY_MESSAGES.not_school : galleryMessageFor(code));

/** The window drawn from its step: 'save_first' | 'loading' | 'nickname' | 'confirm' | 'done' | 'error'. */
export function PublishView({ step, nickname, name, message, busy, titleId, stripped = false, onName, onSaveName, onRename, onCancelName, onPublish, onClose }) {
  const close = <button type="button" className="tbtn" onClick={onClose} autoFocus>{T.close}</button>;
  return <>
    <header><h2 id={titleId}>{T.title}</h2></header>
    {step === 'save_first' && <>
      <p className="cloud-message" role="alert">{T.saveFirst}</p>
      <p className="cloud-note">{T.saveWhere}</p>
      <div className="cloud-buttons">{close}</div>
    </>}
    {step === 'loading' && <>
      <p className="cloud-busy" role="status">{T.loading}</p>
      <div className="cloud-buttons"><button type="button" className="tbtn" onClick={onClose}>{T.cancel}</button></div>
    </>}
    {step === 'error' && <>
      <p className="cloud-message" role="alert">{message}</p>
      <div className="cloud-buttons">{close}</div>
    </>}
    {step === 'nickname' && <form onSubmit={event => { event.preventDefault(); onSaveName(); }}>
      <p className="cloud-note">{T.nicknameLead}</p>
      <label className="cloud-field">{T.nickname}<input type="text" value={name} maxLength={40} disabled={busy} autoFocus onChange={event => onName(event.target.value)} /></label>
      {message && <p className="cloud-message" role="alert">{message}</p>}
      <div className="cloud-buttons">
        <button type="submit" className="tbtn on" disabled={busy}>{T.setNickname}</button>
        <button type="button" className="tbtn" disabled={busy} onClick={onCancelName ?? onClose}>{T.cancel}</button>
      </div>
    </form>}
    {step === 'confirm' && <>
      <p>{publishConfirmText(nickname)}</p>
      {stripped && <p className="cloud-note">{T.stripped}</p>}
      {busy && <p className="cloud-busy" role="status">{T.busy}</p>}
      {message && <p className="cloud-message" role="alert">{message}</p>}
      <div className="cloud-buttons">
        <button type="button" className="tbtn on" disabled={busy} onClick={onPublish} autoFocus>{T.publish}</button>
        <button type="button" className="tbtn" disabled={busy} onClick={onRename}>{T.changeNickname}</button>
        <button type="button" className="tbtn" disabled={busy} onClick={onClose}>{T.cancel}</button>
      </div>
    </>}
    {step === 'done' && <>
      <p role="status">{T.done}</p>
      <div className="cloud-buttons">{close}</div>
    </>}
  </>;
}

/** blocked: the open work is not a saved stage without changes. onPublish() → { ok } | { ok:false, code }. */
/** stripped: invisible characters were taken out of the title or sentence (one line in the confirm step). */
export default function PublishDialog({ gallery, blocked, stripped = false, onPublish, onSignedOut, onClose }) {
  const titleId = useId();
  const dialog = useRef(null);
  const [step, setStep] = useState(blocked ? 'save_first' : 'loading');
  const [nickname, setNickname] = useState('');
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const live = useRef(true);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    live.current = true;
    return () => { live.current = false; element.close(); };
  }, []);
  const fail = code => {
    if (code === 'signed_out') onSignedOut?.();
    setMessage(errorText(code)); setStep('error');
  };
  useEffect(() => {
    if (blocked) return;
    void (async () => {
      const result = await gallery.profile();
      if (!live.current) return;
      if (!result?.ok) { fail(result?.code); return; }
      setNickname(result.nickname ?? '');
      setStep(result.nickname ? 'confirm' : 'nickname');
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const saveName = async () => {
    const clean = checkNickname(name);
    if (!clean) { setMessage(T.badNickname); return; }
    setBusy(true); setMessage('');
    const result = await gallery.setProfile(clean);
    if (!live.current) return;
    setBusy(false);
    if (result?.ok) { setNickname(result.nickname ?? clean); setStep('confirm'); return; }
    if (result?.code === 'bad_nickname') { setMessage(T.badNickname); return; }
    fail(result?.code);
  };
  // 「ニックネームを変える」: the nickname step with the current one filled in; やめる there goes back to the confirm step
  const rename = () => { setName(nickname); setMessage(''); setStep('nickname'); };
  const cancelName = nickname ? () => { setMessage(''); setStep('confirm'); } : onClose;
  const publish = async () => {
    setBusy(true); setMessage('');
    const result = await onPublish();
    if (!live.current) return;
    setBusy(false);
    if (result?.ok) { setStep('done'); return; }
    if (result?.code === 'no_nickname') { setStep('nickname'); return; }
    if (result?.code === 'signed_out' || result?.code === 'not_school') { fail(result.code); return; }
    setMessage(result?.code === 'no_picture' ? T.noPicture : galleryMessageFor(result?.code));
  };
  // Escape does nothing while sending (closing then would leave the send running unseen)
  return <dialog ref={dialog} className="cloud-dialog cloud-save gallery-publish" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <PublishView step={step} nickname={nickname} name={name} message={message} busy={busy} titleId={titleId} stripped={stripped}
      onName={setName} onSaveName={saveName} onRename={rename} onCancelName={cancelName} onPublish={publish} onClose={onClose} />
  </dialog>;
}
