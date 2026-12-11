import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEvents } from '@react-three/fiber';
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector2 } from 'three';

// Exercise the installed renderer's real event dispatcher, including click
// bubbling and the pointer-move filter, rather than copying its filter logic.
function scene() {
  let raycasts = 0, clicks = 0, enters = 0;
  const camera = new PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.z = 5; camera.updateMatrixWorld();
  const state = { camera, pointer: new Vector2(), raycaster: new Raycaster(), events: { enabled: true, priority: 1 },
    internal: { interaction: [], hovered: new Map(), capturedMap: new Map(), initialClick: [50, 50], initialHits: [], lastEvent: { current: null } } };
  const store = { getState: () => state };
  state.events.compute = (event, current) => current.raycaster.setFromCamera(current.pointer.set(0, 0), current.camera);
  const geometry = new BoxGeometry(), material = new MeshBasicMaterial();
  for (let i = 0; i < 900; i++) {
    const mesh = new Mesh(geometry, material); mesh.position.x = i * 3; mesh.updateMatrixWorld();
    const raycast = mesh.raycast;
    mesh.raycast = function (...args) { raycasts++; return raycast.apply(this, args); };
    mesh.__r3f = { root: store, eventCount: 3, handlers: { onClick: e => { clicks++; e.stopPropagation(); }, onPointerOver: () => { enters++; }, onPointerOut: () => {} } };
    state.internal.interaction.push(mesh);
  }
  const events = createEvents(store);
  const fire = type => events.handlePointer(type)({ offsetX: 50, offsetY: 50, pointerId: 1, target: {} });
  const hover = enabled => {
    for (const o of state.internal.interaction) {
      o.__r3f.handlers.onPointerOver = enabled ? () => { enters++; } : undefined;
      o.__r3f.handlers.onPointerOut = enabled ? () => {} : undefined;
    }
  };
  return { fire, hover, reset: () => { raycasts = clicks = enters = 0; }, counts: () => ({ raycasts, clicks, enters }),
    dispose: () => { geometry.dispose(); material.dispose(); } };
}

test('preview removes 900 object hit tests per pointer move and editing restores hover detection', () => {
  const s = scene();
  for (let i = 0; i < 100; i++) s.fire('onPointerMove');
  assert.equal(s.counts().raycasts, 90000);
  assert.ok(s.counts().enters > 0);
  s.hover(false); s.reset();
  for (let i = 0; i < 100; i++) s.fire('onPointerMove');
  assert.deepEqual(s.counts(), { raycasts: 0, clicks: 0, enters: 0 });
  s.hover(true); s.fire('onPointerMove');
  assert.equal(s.counts().raycasts, 900); assert.ok(s.counts().enters > 0);
  s.dispose();
});

test('click selection still runs in preview without pointer-move raycasts', () => {
  const s = scene(); s.hover(false);
  s.fire('onPointerMove'); assert.equal(s.counts().raycasts, 0);
  s.fire('onPointerDown'); s.fire('onClick');
  assert.equal(s.counts().clicks, 1);
  s.dispose();
});
