// Sightline view on top of the map: floor tiles coloured by how many places can see them (green = hidden,
// red = seen from everywhere), the longest sightlines as red beams, and exposed spots without cover as orange posts.
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

const low = new THREE.Color('#2fbf71'), mid = new THREE.Color('#f2c94c'), high = new THREE.Color('#eb4d3d');
const colorOf = e => (e < 0.5 ? low.clone().lerp(mid, e / 0.5) : mid.clone().lerp(high, (e - 0.5) / 0.5));

export default function SightlineOverlay({ data }) {
  const tiles = useRef();
  const count = data.cells.length;
  useEffect(() => {
    const mesh = tiles.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    data.cells.forEach((c, i) => {
      m.makeTranslation(c.x, c.h + 0.06, c.z);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, colorOf(c.e));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [data]);
  const beams = useMemo(() => data.lines.map(l => {
    const a = new THREE.Vector3(...l.a), b = new THREE.Vector3(...l.b);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const len = a.distanceTo(b);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), b.clone().sub(a).normalize());
    return { mid, len, q };
  }), [data]);
  return (
    <group raycast={() => null}>
      <instancedMesh ref={tiles} args={[undefined, undefined, count]} frustumCulled={false} raycast={() => null} renderOrder={5}>
        <boxGeometry args={[1.85, 0.04, 1.85]} />
        <meshBasicMaterial transparent opacity={0.62} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      {beams.map((b, i) => (
        <mesh key={`l${i}`} position={b.mid} quaternion={b.q} raycast={() => null} renderOrder={6}>
          <boxGeometry args={[0.14, 0.14, b.len]} />
          <meshBasicMaterial color="#ff3b30" transparent opacity={0.85} toneMapped={false} />
        </mesh>
      ))}
      {data.gaps.map((g, i) => (
        <group key={`g${i}`} position={[g.x, g.h, g.z]}>
          <mesh position={[0, 1.4, 0]} raycast={() => null}><cylinderGeometry args={[0.18, 0.18, 2.8, 10]} /><meshBasicMaterial color="#ff9f0a" toneMapped={false} /></mesh>
          <mesh position={[0, 2.95, 0]} raycast={() => null}><sphereGeometry args={[0.38, 14, 10]} /><meshBasicMaterial color="#ff9f0a" toneMapped={false} /></mesh>
          <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}><ringGeometry args={[1.0, 1.35, 28]} /><meshBasicMaterial color="#ff9f0a" transparent opacity={0.9} toneMapped={false} side={THREE.DoubleSide} /></mesh>
        </group>
      ))}
    </group>
  );
}
