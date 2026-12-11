// (2026-12-08, docs chapter 64) What the 3D view says while it has nothing to show yet: a wait card while a stage is
// being made (the same words as the status line under the sentence box, e.g. a whole town's 10 s notice), and a short
// hint on an empty editor. Both let clicks through (pointer-events: none) and never cover a built stage.
export default function StageStateOverlay({ waiting = '', empty = false }) {
  if (waiting) {
    return <div className="ls-stage-state" aria-hidden="true">
      <div className="ls-wait-card">
        <strong>ステージを作っています</strong>
        <p>{waiting}</p>
        <div className="ls-wait-bar" />
      </div>
    </div>;
  }
  if (!empty) return null;
  return <div className="ls-stage-state">
    <div className="ls-empty-hint">
      <strong>まだ何もありません</strong>
      <p>下の欄に、作りたいステージを1文で書いて「生成」を押すと、ここに出てきます。例の文を押すと、そのまま入ります。</p>
    </div>
  </div>;
}
