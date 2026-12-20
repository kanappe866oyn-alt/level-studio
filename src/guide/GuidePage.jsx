// (2026-12-20) 「エディタの使い方」: every control of the editor on real pictures of it. A number on a picture marks a
// control; pointing at it (or its line in the list beside) lights that place and shows one or two lines about it.
// Opened from the editor (その他の操作 › 操作ガイド, over the work, which stays) and from the top page (#guide).
// It is part of the app bundle, so the desktop app opens it without a network.
import { useEffect, useId, useRef, useState } from 'react';
import { SCENES, ADD_TABLE } from './guideData.js';
import RECTS from './guideRects.json';
import './guide.css';

const picture = name => `${import.meta.env.BASE_URL}guide/${name}.webp`;
const two = n => String(n).padStart(2, '0');

function Shot({ shot, sceneId }) {
  const [active, setActive] = useState(null);
  const listId = useId();
  const data = RECTS[shot.shot];
  // a pin sits on the control's top-left corner; on a tall strip (a side bar, a panel) it sits at its left middle
  const marks = shot.marks.map((m, i) => ({ ...m, n: i + 1, rect: data?.rects[m.key] })).filter(m => m.rect)
    .map(m => ({ ...m, pin: [m.rect[0], m.rect[3] > 25 ? m.rect[1] + m.rect[3] / 2 : m.rect[1]] }));
  const current = marks.find(m => m.n === active);
  if (!data) return null;
  return (
    <div className="gd-shot">
      {shot.caption && <h3 className="gd-caption">{shot.caption}</h3>}
      {/* a cropped picture (one panel) is not blown up: it keeps about its own size, with the list beside it */}
      <div className={`gd-shot-row ${data.w < 900 ? 'small' : ''}`} style={data.w < 900 ? { '--gd-w': `${Math.round(data.w * 1.15)}px` } : undefined}>
        <figure className={`gd-figure ${current ? 'has-active' : ''}`} style={{ aspectRatio: `${data.w} / ${data.h}` }} onMouseLeave={() => setActive(null)} onClick={event => { if (event.target.tagName === 'IMG') setActive(null); }}>
          <img src={picture(shot.shot)} alt={shot.alt} width={data.w} height={data.h} loading={sceneId === 'start' ? 'eager' : 'lazy'} decoding="async" />
          {current && <span className="gd-spot" aria-hidden="true" style={{ left: `${current.rect[0]}%`, top: `${current.rect[1]}%`, width: `${current.rect[2]}%`, height: `${current.rect[3]}%` }} />}
          {marks.map(m => (
            <button key={m.n} type="button" className={`gd-pin ${active === m.n ? 'on' : ''}`} aria-describedby={`${listId}-${m.n}`} aria-pressed={active === m.n}
              style={{ left: `clamp(0px, calc(${m.pin[0]}% - 19px), calc(100% - 26px))`, top: `clamp(0px, calc(${m.pin[1]}% - 19px), calc(100% - 26px))` }}
              onMouseEnter={() => setActive(m.n)} onFocus={() => setActive(m.n)} onClick={() => setActive(m.n)}>
              {m.n}<span className="gd-sr">{m.name}</span>
            </button>
          ))}
          {current && <div className={`gd-bubble ${current.rect[0] > 55 ? 'right' : ''} ${current.rect[1] > 55 ? 'up' : ''}`} role="status"
            style={current.rect[0] > 55 ? { right: `${Math.max(2, 100 - current.rect[0] - current.rect[2])}%`, ...(current.rect[1] > 55 ? { bottom: `${100 - current.rect[1] + 1.5}%` } : { top: `${current.rect[1] + current.rect[3] + 1.5}%` }) }
              : { left: `${Math.max(2, current.rect[0])}%`, ...(current.rect[1] > 55 ? { bottom: `${100 - current.rect[1] + 1.5}%` } : { top: `${current.rect[1] + current.rect[3] + 1.5}%` }) }}>
            <strong><b>{current.n}</b>{current.name}</strong><span>{current.text}</span>
          </div>}
        </figure>
        {/* (a phone: the description sits right under the picture instead of over it) */}
        <p className="gd-now" aria-hidden="true">{current ? <><b>{current.n}</b><strong>{current.name}</strong>{current.text}</> : '番号を押すと、説明が出ます。'}</p>
        <ol className="gd-list">
          {marks.map(m => (
            <li key={m.n} id={`${listId}-${m.n}`} className={active === m.n ? 'on' : ''} onMouseEnter={() => setActive(m.n)} onMouseLeave={() => setActive(null)}>
              <b aria-hidden="true">{m.n}</b><div><strong>{m.name}</strong><span>{m.text}</span></div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export default function GuidePage({ onBack, backLabel = '戻る' }) {
  const root = useRef(null);
  // Escape goes back, as from a dialog
  useEffect(() => {
    const key = event => { if (event.key === 'Escape' && !event.defaultPrevented) onBack?.(); };
    window.addEventListener('keydown', key);
    root.current?.focus();
    return () => window.removeEventListener('keydown', key);
  }, [onBack]);
  const jump = id => event => {
    event.preventDefault();
    root.current?.querySelector(`#gd-${id}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };
  return (
    <div className="gd" ref={root} tabIndex={-1} role="document" aria-labelledby="gd-title">
      <header className="gd-header">
        <div className="gd-wrap gd-header-row">
          <span className="gd-brand"><img src={`${import.meta.env.BASE_URL}brand/logo-mark-128.webp`} alt="" width="32" height="32" /><span>LEVEL STUDIO</span></span>
          <button type="button" className="gd-back" onClick={onBack}>{backLabel}</button>
        </div>
      </header>
      <main className="gd-wrap">
        <section className="gd-hero">
          <p className="gd-kicker">HOW TO USE</p>
          <h1 id="gd-title">エディタの使い方</h1>
          <p className="gd-lead">画面の番号に触れると、その場所が光って説明が出ます。</p>
          <nav className="gd-toc" aria-label="場面">
            {SCENES.map((s, i) => <a key={s.id} href={`#gd-${s.id}`} onClick={jump(s.id)}><b>{two(i + 1)}</b>{s.title}</a>)}
          </nav>
        </section>
        {SCENES.map((s, i) => (
          <section key={s.id} id={`gd-${s.id}`} className="gd-scene" aria-labelledby={`gd-${s.id}-title`}>
            <div className="gd-scene-head">
              <span className="gd-num" aria-hidden="true">{two(i + 1)}</span>
              <div><h2 id={`gd-${s.id}-title`}>{s.title}</h2><p>{s.lead}</p></div>
            </div>
            {s.shots.map(shot => <Shot key={shot.shot} shot={shot} sceneId={s.id} />)}
            {s.addTable && <div className="gd-table-wrap"><h3 className="gd-caption">「＋ 一覧から足す」に並ぶ部品</h3>
              <table className="gd-table"><tbody>
                {ADD_TABLE.map(row => row.groups.map(([group, items], gi) => <tr key={row.modes + group}>
                  {gi === 0 && <th rowSpan={row.groups.length} scope="row">{row.modes}</th>}<td className="gd-group">{group}</td><td>{items}</td>
                </tr>))}
              </tbody></table></div>}
            {s.keys && <div className="gd-table-wrap"><h3 className="gd-caption">キー</h3>
              <dl className="gd-keys">{s.keys.map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}</dl></div>}
            {s.notes && <ul className="gd-notes">{s.notes.map(n => <li key={n}>{n}</li>)}</ul>}
          </section>
        ))}
        <footer className="gd-footer"><button type="button" className="gd-back gd-back-big" onClick={onBack}>{backLabel}</button></footer>
      </main>
    </div>
  );
}
