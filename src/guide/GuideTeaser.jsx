// (2026-12-20) The top page's short look at the editor: five scenes of the work, each a real picture of the editor
// with the place it happens lit. It moves on by itself only while it is on screen and nobody points at it; with
// prefers-reduced-motion it stays still and the steps are chosen by hand. 「使い方を見る」 opens the how-to page.
import { useEffect, useRef, useState } from 'react';
import RECTS from './guideRects.json';

const STEPS = [
  { word: '書く', text: '1文を書いて「生成」', shot: 'before', keys: ['input', 'go'] },
  { word: 'できる', text: '検査つきのステージができる', shot: 'after', keys: ['mode', 'fidelity'] },
  { word: '直す', text: '部品を選んで、直す・足す', shot: 'edit', keys: ['target', 'ask'] },
  { word: '歩く', text: 'テストプレイで歩いて確かめる', shot: 'play', keys: ['hint', 'stop'] },
  { word: '書き出す', text: 'GLBで Blender・Unity へ', shot: 'save', keys: ['glb'] },
];
const picture = name => `${import.meta.env.BASE_URL}guide/${name}.webp`;
// the box around all the step's controls, in % of its picture
function spot(step) {
  const boxes = step.keys.map(k => RECTS[step.shot]?.rects[k]).filter(Boolean);
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map(b => b[0])), y = Math.min(...boxes.map(b => b[1]));
  const x1 = Math.max(...boxes.map(b => b[0] + b[2])), y1 = Math.max(...boxes.map(b => b[1] + b[3]));
  return { left: `${x - 0.6}%`, top: `${y - 1}%`, width: `${x1 - x + 1.2}%`, height: `${y1 - y + 2}%` };
}

export default function GuideTeaser({ onOpenGuide }) {
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [seen, setSeen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    const element = box.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: 0.35 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!seen || paused || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(() => setStep(s => (s + 1) % STEPS.length), 3200);
    return () => clearTimeout(timer);
  }, [seen, paused, step]);
  return (
    <div className="lp-tour" ref={box} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <ol className="lp-tour-steps">
        {STEPS.map((s, i) => <li key={s.word}>
          <button type="button" className={i === step ? 'on' : ''} aria-pressed={i === step} onClick={() => setStep(i)}>
            <b>{i + 1}</b><span><strong>{s.word}</strong>{s.text}</span>
          </button>
        </li>)}
      </ol>
      <div className="lp-tour-screen">
        {STEPS.map((s, i) => <img key={s.shot} src={picture(s.shot)} alt={i === step ? `エディタの画面：${s.text}` : ''} aria-hidden={i === step ? undefined : 'true'}
          className={i === step ? 'on' : ''} loading="lazy" width={RECTS[s.shot]?.w} height={RECTS[s.shot]?.h} />)}
        {STEPS.map((s, i) => <span key={s.word} className={`lp-tour-spot ${i === step ? 'on' : ''}`} style={spot(s) || undefined} aria-hidden="true" />)}
      </div>
      <button type="button" className="lp-button lp-tour-go" onClick={onOpenGuide}>使い方を見る</button>
    </div>
  );
}
