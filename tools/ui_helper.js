// Loaded into the editor page while it is checked in a browser (served by tools/capture_server.mjs):
//   await import('http://127.0.0.1:5199/helper.js')   ->  window.__ls
// It drives the same buttons a person uses (text box, 新規生成) and reads back what the screen says. It changes nothing else.
const setNative = (el, value) => { const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); };
const find = (re, sel = 'button') => [...document.querySelectorAll(sel)].find(b => re.test(b.textContent || b.getAttribute('aria-label') || b.placeholder || ''));
const leaf = re => [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && re.test(e.textContent || '') && (e.textContent || '').length < 600).map(e => e.textContent.trim());
window.__ls = {
  info() { const ta = document.querySelector('textarea'); const partial = [...document.querySelectorAll('label')].find(l => /今のステージを修正/.test(l.textContent)); return { textarea: !!ta, partialChecked: partial?.querySelector('input')?.checked, buttons: [...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(t => /生成|更地/.test(t)) }; },
  setPartial(on) { const l = [...document.querySelectorAll('label')].find(x => /今のステージを修正/.test(x.textContent)); const i = l?.querySelector('input'); if (i && i.checked !== on) i.click(); return i?.checked; },
  start(text, theme = '') { window.__aiDebug = []; window.__lsStart = performance.now(); window.__ls.setPartial(false); const ta = document.querySelector('textarea'); setNative(ta, text); const th = document.querySelector('input[placeholder^="テーマ"]'); if (th) setNative(th, theme); const btn = find(/新規生成/); if (!btn) return 'no-button'; setTimeout(() => btn.click(), 50); return 'started'; },
  status() { return leaf(/生成が完了|生成しました|で停止|失敗|時間切れ|キャンセルしました|AI通信|AIが|読み取って|配置して|照合|修正して|整理して|具体化|既存のマップ/).filter(t => !/夕暮れの海辺/.test(t)); },
  done() { return window.__ls.status().some(t => /生成が完了|生成しました|で停止|時間切れ|キャンセルしました/.test(t)); },
  steps() { return (window.__aiDebug || []).map(d => d.step); },
  seconds() { return window.__lsStart ? Math.round((performance.now() - window.__lsStart) / 100) / 10 : null; },
  async post(name, body, query = '') { return fetch('http://127.0.0.1:5199/save?name=' + name + query, { method: 'POST', body }).then(r => r.text()); },
  async capture(name) { return window.__ls.post(name, localStorage.getItem('world-studio-drafts-v1')); },
  // The files the editor offers for download (save, GLB) are captured here instead of going to a download folder.
  hookDownloads() { if (window.__lsHooked) return 'already'; window.__lsHooked = true; window.__lsBlobs = []; const create = URL.createObjectURL.bind(URL); URL.createObjectURL = blob => { window.__lsBlobs.push(blob); return create(blob); }; return 'hooked'; },
  async sendBlob(index, name) { const blob = window.__lsBlobs[index]; if (!blob) return 'no-blob'; const buffer = new Uint8Array(await blob.arrayBuffer()); let binary = ''; for (let i = 0; i < buffer.length; i += 0x8000) binary += String.fromCharCode(...buffer.subarray(i, i + 0x8000)); return window.__ls.post(name, btoa(binary), '&encoding=base64'); },
  blobs() { return (window.__lsBlobs || []).map(b => ({ size: b.size, type: b.type })); },
};
export default true;
