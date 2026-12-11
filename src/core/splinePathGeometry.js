import {CatmullRomCurve3,Vector3,TubeGeometry} from 'three';
export const splinePathRadius = width => Math.min(2,Math.max(.5,(width??4)/2));
export const SPLINE_PATH_FLATNESS = .08;

// Flatten around each authored centreline point, not around world Y=0. The
// old mesh scale also compressed the elevation of an entire raised path.
export function createSplinePathGeometry(points,{radius=1,flatness=.08,textured=false}={}) {
  const curve=new CatmullRomCurve3(points.map(p=>new Vector3(...p)));
  const geometry=new TubeGeometry(curve,64,radius,8,false),positions=geometry.attributes.position,uv=geometry.attributes.uv;
  const length=curve.getLength();
  for(let ring=0;ring<=64;ring++){
    const centre=curve.getPointAt(ring/64);
    for(let side=0;side<=8;side++){
      const i=ring*9+side;
      positions.setY(i,centre.y+(positions.getY(i)-centre.y)*flatness);
      if(textured)uv.setXY(i,uv.getX(i)*length,uv.getY(i)*radius*2);
    }
  }
  geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
  return geometry;
}
