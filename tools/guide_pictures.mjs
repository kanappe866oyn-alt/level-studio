// (2026-12-20) Turns the editor pictures from tools/guide_shots.mjs into the how-to page's pictures:
// crops some of them, writes public/guide/<name>.webp and src/guide/guideRects.json (each button's box in % of its picture).
//   node tools/guide_pictures.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const dir = path.resolve('output/guide-shots');
const shots = JSON.parse(fs.readFileSync(path.join(dir, 'rects.json'), 'utf8'));
// crop: the union of these boxes plus a margin (CSS px); no crop = the whole window
const CROPS = {
  model: { keys: ['editbar'], pad: 20 },
  account: { keys: ['toggle', 'panel'], pad: 24 },
  mypage: { keys: ['dialog'], pad: 24 },
  cloudlist: { keys: ['dialog'], pad: 24 },
};
const WIDTH = { full: 1600, crop: 1100 };

const out = {};
fs.mkdirSync('public/guide', { recursive: true });
for (const [name, shot] of Object.entries(shots)) {
  const [vw, vh] = shot.view;
  const scale = shot.size.width / vw; // picture px per CSS px
  let box = [0, 0, vw, vh];
  const crop = CROPS[name];
  if (crop) {
    const boxes = crop.keys.map(k => shot.rects[k]).filter(Boolean);
    const x0 = Math.max(0, Math.min(...boxes.map(b => b[0])) - crop.pad);
    const y0 = Math.max(0, Math.min(...boxes.map(b => b[1])) - crop.pad - (crop.extra?.top || 0));
    const x1 = Math.min(vw, Math.max(...boxes.map(b => b[0] + b[2])) + crop.pad);
    const y1 = Math.min(vh, Math.max(...boxes.map(b => b[1] + b[3])) + crop.pad);
    box = [x0, y0, x1 - x0, y1 - y0];
  }
  const px = box.map(v => Math.round(v * scale));
  px[2] = Math.min(px[2], shot.size.width - px[0]); px[3] = Math.min(px[3], shot.size.height - px[1]);
  const width = Math.min(px[2], crop ? WIDTH.crop : WIDTH.full);
  const info = await sharp(path.join(dir, `${name}.png`)).extract({ left: px[0], top: px[1], width: px[2], height: px[3] })
    .resize({ width }).webp({ quality: 82 }).toFile(path.join('public/guide', `${name}.webp`));
  const pct = v => Math.round(v * 10000) / 100;
  const rects = {};
  for (const [key, r] of Object.entries(shot.rects)) {
    if (!r) continue;
    const x = Math.max(r[0], box[0]), y = Math.max(r[1], box[1]);
    const x1 = Math.min(r[0] + r[2], box[0] + box[2]), y1 = Math.min(r[1] + r[3], box[1] + box[3]);
    if (x1 <= x || y1 <= y) continue; // outside the crop
    rects[key] = [pct((x - box[0]) / box[2]), pct((y - box[1]) / box[3]), pct((x1 - x) / box[2]), pct((y1 - y) / box[3])];
  }
  out[name] = { w: info.width, h: info.height, rects };
  console.log(name, info.width, 'x', info.height, Math.round(info.size / 1024) + 'KB');
}
fs.mkdirSync('src/guide', { recursive: true });
fs.writeFileSync('src/guide/guideRects.json', JSON.stringify(out, null, 1) + '\n');
