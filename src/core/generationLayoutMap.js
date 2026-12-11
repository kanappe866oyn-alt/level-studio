import { worldXZ } from './spatialGeometry.js';

const WIDTH = 512, PADDING = 24;
const floorRoles = new Set(['ground', 'landform', 'platform', 'path', 'corridor', 'bridge', 'climb']);
const colors = { ground: [211, 214, 216], landform: [176, 185, 160], path: [190, 160, 116], corridor: [190, 160, 116], platform: [190, 160, 116], bridge: [190, 160, 116], climb: [190, 160, 116], water: [75, 159, 213], plant: [100, 174, 110], tree: [43, 120, 76], building: [175, 104, 91], wall: [143, 112, 128], prop: [105, 139, 195] };
const digits = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
const finite3 = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);

// This deliberately depicts projected size boxes, not unseen GLB geometry.
// +X is right, +Z is down; one world-to-pixel scale for both axes.
export function describeLayoutMap(objects) {
  const source = (Array.isArray(objects) ? objects : []).flatMap((o, i) => {
    if (!o || !finite3(o.pos) || !finite3(o.size) || o.size.some(v => v <= 0) || (o.rot !== undefined && !finite3(o.rot))) return [];
    const points = [-1, 1].flatMap(x => [-1, 1].map(z => worldXZ(o, x * o.size[0] / 2, z * o.size[2] / 2)));
    // Traverse perimeter rather than the bow-tie order above.
    return [{ index: i + 1, id: o.id, role: o.role, pos: [...o.pos], size: [...o.size], rot: [...(o.rot || [0, 0, 0])], worldPoints: [points[0], points[2], points[3], points[1]], color: colors[o.role] || [174, 149, 85] }];
  });
  if (!source.length) return { width: WIDTH, height: WIDTH, extent: null, records: [], legend: [] };
  const points = source.flatMap(r => r.worldPoints);
  const extent = [Math.min(...points.map(p => p[0])), Math.max(...points.map(p => p[0])), Math.min(...points.map(p => p[1])), Math.max(...points.map(p => p[1]))];
  const cx = (extent[0] + extent[1]) / 2, cz = (extent[2] + extent[3]) / 2;
  const scale = (WIDTH - 2 * PADDING) / Math.max(extent[1] - extent[0], extent[3] - extent[2], .1);
  const records = source.map(({ worldPoints, ...record }) => ({ ...record, points: worldPoints.map(([x, z]) => [WIDTH / 2 + (x - cx) * scale, WIDTH / 2 + (z - cz) * scale]) }));
  records.sort((a, b) => Number(floorRoles.has(b.role)) - Number(floorRoles.has(a.role)) || (a.pos[1] + a.size[1] / 2) - (b.pos[1] + b.size[1] / 2) || a.index - b.index);
  return { width: WIDTH, height: WIDTH, extent, records, legend: records.map(({ index, id, role, pos, size }) => ({ index, id, role, y: pos[1], size })) };
}

function rasterize(map) {
  const data = new Uint8Array(WIDTH * WIDTH * 3).fill(248);
  const pixel = (x, y, color, alpha = 1) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || x >= WIDTH || y < 0 || y >= WIDTH) return;
    const offset = (y * WIDTH + x) * 3;
    for (let c = 0; c < 3; c++) data[offset + c] = Math.round(data[offset + c] * (1 - alpha) + color[c] * alpha);
  };
  const line = (a, b, color) => {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))));
    for (let i = 0; i <= steps; i++) pixel(a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps, color);
  };
  for (const r of map.records) {
    const minY = Math.max(0, Math.floor(Math.min(...r.points.map(p => p[1])))), maxY = Math.min(WIDTH - 1, Math.ceil(Math.max(...r.points.map(p => p[1]))));
    for (let y = minY; y <= maxY; y++) {
      const crossings = [];
      for (let j = 0; j < 4; j++) {
        const a = r.points[j], b = r.points[(j + 1) % 4];
        if ((a[1] > y + .5) !== (b[1] > y + .5)) crossings.push(a[0] + (y + .5 - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
      }
      crossings.sort((a, b) => a - b);
      for (let j = 0; j + 1 < crossings.length; j += 2) for (let x = Math.max(0, Math.floor(crossings[j])); x <= Math.min(WIDTH - 1, Math.ceil(crossings[j + 1])); x++) pixel(x, y, r.color, .65);
    }
    for (let j = 0; j < 4; j++) line(r.points[j], r.points[(j + 1) % 4], r.color.map(c => Math.round(c * .6)));
  }
  // Labels are added last so upper objects do not erase lower IDs. Overlapping
  // labels are possible; the full numeric legend remains in the review text.
  for (const r of map.records) {
    const label = String(r.index), cx = r.points.reduce((n, p) => n + p[0], 0) / 4, cy = r.points.reduce((n, p) => n + p[1], 0) / 4;
    const start = Math.round(cx - label.length * 2), top = Math.round(cy - 2);
    for (let y = -1; y < 6; y++) for (let x = -1; x < label.length * 4; x++) pixel(start + x, top + y, [255, 255, 255], .8);
    for (let d = 0; d < label.length; d++) for (let i = 0; i < 15; i++) if (digits[Number(label[d])][i] === '1') pixel(start + d * 4 + i % 3, top + Math.floor(i / 3), [20, 24, 30]);
  }
  // Positive-X and positive-Z direction indicators, independent of any scene.
  line([WIDTH - 35, 12], [WIDTH - 12, 12], [40, 40, 40]);
  line([WIDTH - 12, 12], [WIDTH - 17, 8], [40, 40, 40]);
  line([12, WIDTH - 35], [12, WIDTH - 12], [40, 40, 40]);
  line([12, WIDTH - 12], [8, WIDTH - 17], [40, 40, 40]);
  return data;
}

const concat = arrays => { const out = new Uint8Array(arrays.reduce((n, a) => n + a.length, 0)); let offset = 0; for (const a of arrays) { out.set(a, offset); offset += a.length; } return out; };
const u32 = n => new Uint8Array([n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255]);
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
function chunk(type, data) {
  const body = concat([new TextEncoder().encode(type), data]); let crc = 0xffffffff;
  for (const byte of body) crc = crcTable[(crc ^ byte) & 255] ^ crc >>> 8;
  return concat([u32(data.length), body, u32((crc ^ 0xffffffff) >>> 0)]);
}
async function encodePNG(rgb) {
  const rows = new Uint8Array(WIDTH * (1 + WIDTH * 3));
  for (let y = 0; y < WIDTH; y++) rows.set(rgb.subarray(y * WIDTH * 3, (y + 1) * WIDTH * 3), y * (1 + WIDTH * 3) + 1);
  const stream = new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  return concat([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', concat([u32(WIDTH), u32(WIDTH), new Uint8Array([8, 2, 0, 0, 0])])), chunk('IDAT', compressed), chunk('IEND', new Uint8Array())]);
}

export async function createLayoutMapPart(objects) {
  const map = describeLayoutMap(objects);
  if (!map.records.length) return null;
  const png = await encodePNG(rasterize(map)); let binary = '';
  for (let i = 0; i < png.length; i += 8192) binary += String.fromCharCode(...png.subarray(i, i + 8192));
  const round = values => values.map(n => +n.toFixed(3));
  const description = `これは最終配置を同じ縮尺で真上から投影した概略外接矩形図。+Xは右、+Zは下。画面端の矢印も同方向。範囲[minX,maxX,minZ,maxZ]=${JSON.stringify(round(map.extent))}m。地面を含む全物体を収めている。数字は以下のindexとIDに対応。薄灰=地面、黄土=歩く床、緑=植物、濃緑=木、赤茶=建物、紫=壁、青=小物/設備、水色=水。これは役割の色であり、モデルの実色・質感・3D外観ではない。高い物を後に半透明で重ねる。木の幅は樹冠の幅であり幹ではない。穴や透過、terrain/riverの実輪郭、上下階、X/Z傾斜は簡略化している。図だけで通行可否・衝突・形状・接地を断定せず最終配置の座標/プロフィール/歩行検査も参照。数字は重なることがある。index凡例:${JSON.stringify(map.legend.map(r => ({ ...r, y: +r.y.toFixed(3), size: round(r.size) })))}`;
  return { part: { inlineData: { mimeType: 'image/png', data: btoa(binary) } }, description, map };
}
