// (2026-12-10, docs chapter 71) The editor's cut-away: everything above `y` is not drawn (the renderer's clipping plane).
// A cave seen with 「中を見る（岩の天井を外す）」 was a dark mountain top with narrow black grooves; cut at the passages'
// headroom it shows the passages and chambers from above. Only the picture: the stage, its colliders and the test play
// are unchanged (y null: nothing is cut).
import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { Plane, Vector3 } from 'three';

// (the renderer is three.js's own object, changed outside React's state)
const setPlanes = (renderer, planes) => { renderer.clippingPlanes = planes; };

export default function ClipAbove({ y = null }) {
  const gl = useThree(s => s.gl);
  useEffect(() => {
    setPlanes(gl, y == null ? [] : [new Plane(new Vector3(0, -1, 0), y)]);
    return () => setPlanes(gl, []);
  }, [gl, y]);
  return null;
}
