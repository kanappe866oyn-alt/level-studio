import { Environment, Lightformer } from '@react-three/drei';

// Imported metal models need reflected light, including in generated scenes.
// Capture once at low resolution without a network texture dependency.
export default function LocalReflectionLighting() {
  return <Environment resolution={64} frames={1}>
    <color attach="background" args={['#6e7884']} />
    <Lightformer position={[0, 8, 0]} scale={[12, 12]} color="#fff4e3" intensity={1.5} />
    <Lightformer position={[-8, 2, 4]} scale={[10, 8]} color="#d4e4f4" intensity={1} />
    <Lightformer position={[7, 3, -5]} scale={[8, 10]} color="#ffffff" intensity={1.2} />
  </Environment>;
}
