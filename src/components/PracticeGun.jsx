// Original low-poly practice carbine and gloved hands, built only from primitives.
// A separate HUD scene clears depth after the stage (and after SSAO, if enabled).
import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Hud, PerspectiveCamera } from '@react-three/drei';

function Block({ p, s, color, rotation }) {
  return <mesh position={p} rotation={rotation}><boxGeometry args={s} /><meshStandardMaterial color={color} roughness={0.72} metalness={0.25} /></mesh>;
}

function GunModel({ fired }) {
  const root = useRef(), flash = useRef(), flashLight = useRef();
  const { size } = useThree();
  useFrame(() => {
    const age = (performance.now() - fired.current) / 1000;
    const kick = age < 0.25 ? Math.sin(Math.min(1, age / 0.035) * Math.PI / 2) * Math.exp(-age * 16) : 0;
    root.current.position.set(Math.min(0.34, size.width / size.height * 0.24), -0.22, -1.05 + kick * 0.07);
    root.current.rotation.set(0.02 + kick * 0.15, 0.025, -0.035 + kick * 0.035);
    flash.current.visible = age >= 0 && age < 0.065;
    flashLight.current.intensity = flash.current.visible ? 0.7 : 0;
    flash.current.rotation.z = age * 35;
  });
  return <group ref={root}>
    <Block p={[0, 0, 0]} s={[0.12, 0.15, 0.4]} color="#394c56" />
    <Block p={[0, -0.018, -0.31]} s={[0.1, 0.12, 0.28]} color="#bc7741" />
    <Block p={[0, 0.025, -0.53]} s={[0.052, 0.055, 0.23]} color="#293740" />
    <Block p={[0, 0.025, -0.67]} s={[0.073, 0.075, 0.075]} color="#19252c" />
    <Block p={[0, 0.09, -0.075]} s={[0.065, 0.04, 0.35]} color="#1e2b32" />
    <Block p={[0, 0.145, 0.005]} s={[0.056, 0.075, 0.045]} color="#1e2b32" />
    <Block p={[0, 0.145, -0.43]} s={[0.025, 0.065, 0.025]} color="#1e2b32" />
    <Block p={[0, -0.16, 0.1]} s={[0.085, 0.22, 0.1]} color="#1f3038" rotation={[-0.25, 0, 0]} />
    <Block p={[0, -0.17, -0.09]} s={[0.08, 0.22, 0.12]} color="#67767b" rotation={[0.12, 0, 0]} />
    <Block p={[0, -0.02, 0.32]} s={[0.11, 0.14, 0.24]} color="#a76436" />
    <Block p={[0.035, -0.15, 0.12]} s={[0.14, 0.13, 0.17]} color="#465c5b" rotation={[0.1, 0, -0.2]} />
    <Block p={[0.055, -0.31, 0.33]} s={[0.16, 0.17, 0.42]} color="#64776c" rotation={[0.32, -0.05, 0]} />
    <Block p={[-0.03, -0.105, -0.32]} s={[0.145, 0.12, 0.17]} color="#465c5b" />
    <Block p={[-0.17, -0.28, -0.12]} s={[0.15, 0.15, 0.4]} color="#64776c" rotation={[-0.5, 0.45, -0.3]} />
    <group ref={flash} position={[0, 0.025, -0.73]} visible={false}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}><coneGeometry args={[0.085, 0.24, 6]} /><meshBasicMaterial color="#ffca55" toneMapped={false} /></mesh>
      <mesh><sphereGeometry args={[0.06, 8, 6]} /><meshBasicMaterial color="#fff6d6" toneMapped={false} /></mesh>
    </group>
    {/* Keep the light count fixed so a shot does not create a new lit shader. */}
    <pointLight ref={flashLight} position={[0, 0.025, -0.73]} color="#ffcb70" intensity={0} distance={2} />
  </group>;
}

export default function PracticeGun({ fired, postprocessed }) {
  return <Hud renderPriority={postprocessed ? 2 : 1}>
    <PerspectiveCamera makeDefault fov={50} near={0.01} far={5} position={[0, 0, 0]} />
    <hemisphereLight args={['#f0f5ff', '#5e6c70', 2.3]} />
    <directionalLight position={[-2, 4, 3]} intensity={2.5} />
    <GunModel fired={fired} />
  </Hud>;
}
