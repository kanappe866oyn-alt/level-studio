// Rectangles (px, relative to `ref`'s element) of the overlays matching `selector` inside it, kept up to date as
// they appear, disappear or change size. Used to fit the diorama camera into the space the overlays leave free.
import { useEffect, useState } from 'react';

const sameRects = (a, b) => a.length === b.length && a.every((r, i) => r.key === b[i].key && r.x === b[i].x && r.y === b[i].y && r.w === b[i].w && r.h === b[i].h);

export function useOverlayRects(ref, selector, enabled = true) {
  const [rects, setRects] = useState([]);
  useEffect(() => {
    const host = ref.current;
    if (!enabled || !host || typeof ResizeObserver === 'undefined') return undefined;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const base = host.getBoundingClientRect();
        const list = [...host.querySelectorAll(selector)].map(element => {
          const b = element.getBoundingClientRect();
          if (!b.width || !b.height) return null;
          return { key: element.className, x: Math.round(b.x - base.x), y: Math.round(b.y - base.y), w: Math.round(b.width), h: Math.round(b.height) };
        }).filter(Boolean);
        setRects(previous => (sameRects(previous, list) ? previous : list));
      });
    };
    const resize = new ResizeObserver(measure);
    const watch = () => { resize.disconnect(); resize.observe(host); host.querySelectorAll(selector).forEach(element => resize.observe(element)); };
    const mutation = new MutationObserver(() => { watch(); measure(); });
    mutation.observe(host, { childList: true, subtree: true });
    watch();
    measure();
    return () => { cancelAnimationFrame(frame); resize.disconnect(); mutation.disconnect(); };
  }, [ref, selector, enabled]);
  return enabled ? rects : [];
}
