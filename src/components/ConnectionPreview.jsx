import React from 'react';
import { getCollisionParts } from '../core/spatialGeometry.js';

// 確定前の配置案: 段・踊り場の実際の形を、半透明の面でマップに重ねて見せる（マップのデータには入らない）。
export default function ConnectionPreview({ parts }) {
  if (!parts?.length) return null;
  return (
    <group>
      {parts.flatMap(part => getCollisionParts(part).map((box, i) => (
        <mesh key={`${part.id}:${i}`} position={box.pos} rotation={box.rot || [0, 0, 0]} renderOrder={5}>
          <boxGeometry args={box.size} />
          <meshBasicMaterial color={part.role === 'platform' ? '#f4b942' : '#2dd4bf'} transparent opacity={0.6} depthWrite={false} />
        </mesh>
      )))}
    </group>
  );
}
