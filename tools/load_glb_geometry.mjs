import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Measure the actual model in Node without browser image decoding. Only this
// in-memory inspection copy loses materials; distributed GLBs are untouched.
export function rewriteGLBJSON(file, json) {
  if (file.readUInt32LE(0) !== 0x46546c67) throw new Error('Invalid GLB');
  const length = file.readUInt32LE(12);
  const text = Buffer.from(JSON.stringify(json)), padded = Buffer.alloc(Math.ceil(text.length / 4) * 4, 0x20); text.copy(padded);
  const rest = file.subarray(20 + length), header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(20 + padded.length + rest.length, 8); header.writeUInt32LE(padded.length, 12); header.writeUInt32LE(0x4e4f534a, 16);
  return Buffer.concat([header, padded, rest]);
}

export async function loadGLBGeometry(file) {
  const length = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + length));
  delete json.images; delete json.textures; delete json.materials;
  for (const mesh of json.meshes || []) for (const primitive of mesh.primitives) delete primitive.material;
  const glb = rewriteGLBJSON(file, json);
  return (await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '')).scene;
}
