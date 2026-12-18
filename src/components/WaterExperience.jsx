import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BufferGeometry, BufferAttribute, Color, FogExp2 } from 'three';
import { fallNotice } from '../core/water.js';

// One place for the blue veil, distance haze, muffling, splash, ripple and recovery fade.
export default function WaterExperience({ sequence, waterView, audio, wholeUnderwater = false }) {
  const { scene, gl } = useThree();
  const overlay = useRef(null), fog = useRef(null), particles = useRef(null), ripple = useRef(null);
  const underwaterFog = useMemo(() => new FogExp2('#165e83', 0.075), []);
  const clearUnderwaterFog = useMemo(() => new FogExp2('#165e83', 0.009), []);
  const geometry = useMemo(() => {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(28 * 3), 3)); return g;
  }, []);
  useEffect(() => {
    const host = gl.domElement.parentElement, doc = gl.domElement.ownerDocument;
    const position = host?.style.position, priority = host?.style.getPropertyPriority('position');
    const needsPosition = host && ['', 'static'].includes(doc.defaultView.getComputedStyle(host).position);
    let el;
    if (host) {
      if (needsPosition) host.style.setProperty('position', 'relative', priority);
      el = doc.createElement('div');
      const notice = doc.createElement('div');
      // Follow the canvas wrapper's size, and stay below the editor's play controls.
      Object.assign(el.style, { position:'absolute', inset:'0', overflow:'hidden', pointerEvents:'none', zIndex:'1', opacity:'0', background:'#06111e' });
      Object.assign(notice.style, { position:'absolute', left:'0', right:'0', top:'30%', textAlign:'center', color:'#fff', fontSize:'24px', fontWeight:'bold', textShadow:'0 2px 8px #000' });
      notice.setAttribute('role','status'); notice.setAttribute('aria-live','polite');
      el.appendChild(notice); host.appendChild(el); overlay.current = { el, notice };
    }
    return () => {
      el?.remove(); overlay.current = null;
      if (needsPosition && host.style.position === 'relative') host.style.setProperty('position', position, priority);
      audio.dispose(); geometry.dispose();
      if (fog.current) { scene.fog = fog.current.original; fog.current = null; }
    };
  }, [audio, geometry, scene, gl]);
  useFrame(({ scene }, dt) => {
    const submerged = waterView.update(dt), e = sequence.effect, time = e.elapsed;
    const activeFog=wholeUnderwater?clearUnderwaterFog:underwaterFog;
    audio.setSubmerged(submerged);
    if (submerged && !fog.current) { fog.current = {original:scene.fog}; scene.fog = activeFog; }
    else if (!submerged && fog.current) { scene.fog = fog.current.original; fog.current = null; }
    if (submerged) { scene.fog = activeFog; activeFog.color.set('#165e83'); }
    const shade = time < 0.18 ? time / 0.18 * 0.4 : time < 0.45 ? 0.4 + (time - 0.18) / 0.27 * 0.6 : Math.max(0, 1 - (time - 0.45) / 0.35);
    if (overlay.current) {
      overlay.current.el.style.opacity = String(Math.max(shade, submerged ? 0.22 : 0));
      overlay.current.el.style.background = submerged && time > 0.8 ? '#1479a8' : '#06111e';
      const message = time < 0.8 ? fallNotice(e.kind) : '';
      if (overlay.current.notice.textContent !== message) overlay.current.notice.textContent = message;
    }
    const splash = time < 0.45 && ['water','goo','syrup','lava'].includes(e.kind);
    if (particles.current) {
      particles.current.visible = splash;
      if (splash) {
        particles.current.position.set(...e.position);
        const attr = particles.current.geometry.attributes.position;
        for (let i=0;i<28;i++) { const a=i*2.39996,s=0.7+(i%5)*0.25; attr.setXYZ(i, Math.cos(a)*time*s, time*(9+i%4*1.1)-4.9*time*time, Math.sin(a)*time*s); }
        attr.needsUpdate = true;
        particles.current.material.color.set(e.kind === 'lava' ? '#ff9b45' : e.kind === 'syrup' ? '#efb3b7' : '#d2f1ff');
        particles.current.material.opacity = Math.max(0, 1-time/0.5);
      }
    }
    if (ripple.current) {
      const moving = waterView.ripple.elapsed < 0.7;
      ripple.current.visible = splash || moving;
      if (splash || moving) {
        const p = splash ? e.position : waterView.ripple.position, age = splash ? time : waterView.ripple.elapsed;
        ripple.current.position.set(p[0],p[1]+0.06,p[2]);
        ripple.current.scale.setScalar(0.25+age*(splash ? 4 : 1.4));
        ripple.current.material.opacity = Math.max(0,0.65*(1-age/(splash ? 0.45 : 0.7)));
      }
    }
  });
  return <>
    <points ref={particles} geometry={geometry} visible={false} frustumCulled={false}><pointsMaterial size={0.09} transparent depthWrite={false} fog={false} color={new Color('#d2f1ff')} /></points>
    <mesh ref={ripple} rotation={[-Math.PI/2,0,0]} visible={false}><ringGeometry args={[0.85,1,32]} /><meshBasicMaterial color="#d2f1ff" transparent depthWrite={false} /></mesh>
  </>;
}

