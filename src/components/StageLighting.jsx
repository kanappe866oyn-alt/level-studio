import React, { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Object3D } from 'three';
import EnvironmentLighting from './EnvironmentLighting';
import { natureLightingBounds } from '../core/natureAppearance.js';
import { stageShadowBounds } from '../core/stageShadowBounds.js';
import { sunDirection } from '../core/stageAtmosphere.js';

export default function StageLighting({ objects, natural, spatial = false, landscape = false, quality, atmosphere = null, ambience = null }) {
  // Light adds up from several sources, so a halved brightness still reads as day; the curve makes low values read as dusk or night.
  const gain = (atmosphere?.brightness ?? 1) ** 1.6, sunTone = atmosphere?.sun_color;
  // The reflection map lights every surface at full strength unless the scene's own environmentIntensity follows the
  // atmosphere. drei writes that value only inside its own effects (which a changed stage does not always rerun) and
  // restores 1 on cleanup, so it is held here every frame instead of being set once.
  useFrame(({ scene }) => { if (scene.environmentIntensity !== gain) scene.environmentIntensity = gain; });
  const sunAim = useMemo(() => atmosphere ? sunDirection(atmosphere) : null, [atmosphere]);
  const settings = useMemo(() => objects.length ? natureLightingBounds(objects) : {centre:[0,0,0],span:30,radius:20}, [objects]);
  const sun = useMemo(() => !settings ? null : sunAim ? settings.centre.map((c, i) => c + sunAim[i] * settings.span * 0.9)
    : [settings.centre[0] - settings.span * 0.45, settings.centre[1] + settings.span * 0.7, settings.centre[2] + settings.span * 0.35], [settings, sunAim]);
  const shadows = useMemo(() => stageShadowBounds(objects,
    sun, settings.centre, quality.shadowSize), [settings, objects, quality.shadowSize, sun]);
  const target = useMemo(() => {
    const object = new Object3D();
    if (settings) object.position.set(...settings.centre);
    return object;
  }, [settings]);
  // A walled room is lit from inside: warm lamps over the subject and along the way to it (no shadows; the sun stays the shadow caster).
  const lamps = ambience?.kind === 'indoor' ? ambience.lights.map((l, i) => <pointLight key={`lamp-${i}`} position={l.pos} color={l.color} intensity={l.intensity * 22 * gain} distance={l.distance} decay={1.6} />) : null;
  if (!natural && !spatial) return <>
    {lamps}
    <EnvironmentLighting intensity={gain} />
    <primitive object={target} />
    <ambientLight intensity={0.5 * gain} />
    <directionalLight key={`plain-${quality.shadowSize}`} castShadow={quality.shadows} position={sun} target={target} color={sunTone} intensity={1.5 * gain} shadow-mapSize={[quality.shadowSize, quality.shadowSize]}
      shadow-camera-left={shadows?.left ?? -settings.radius} shadow-camera-right={shadows?.right ?? settings.radius} shadow-camera-top={shadows?.top ?? settings.radius} shadow-camera-bottom={shadows?.bottom ?? -settings.radius}
      shadow-camera-near={shadows?.near ?? .5} shadow-camera-far={shadows?.far ?? settings.span*3} shadow-bias={shadows?.bias ?? -.00015} shadow-normalBias={shadows?.normalBias ?? .04} />
  </>;
  const { centre, radius, span } = settings;
  return <>
    {lamps}
    <EnvironmentLighting local intensity={gain} />
    <primitive object={target} />
    <hemisphereLight args={['#c6d8e6', '#706452', (landscape ? 1.35 : 2) * gain]} />
    <ambientLight color="#dbe6df" intensity={(landscape ? 0.22 : 0.35) * gain} />
    {landscape && <directionalLight color="#b9d8ea" intensity={0.45} target={target}
      position={[centre[0] + span * 0.5, centre[1] + span * 0.3, centre[2] - span * 0.4]} />}
    <directionalLight key={`sun-${quality.shadowSize}`} castShadow={quality.shadows} color={sunTone || '#fff1d8'} intensity={(landscape ? 2.8 : 2.2) * gain} target={target}
      position={sun}
      shadow-mapSize={[quality.shadowSize, quality.shadowSize]} shadow-bias={shadows?.bias ?? -0.00015} shadow-normalBias={shadows?.normalBias ?? (spatial ? 0.12 : 0.04)}
      shadow-camera-left={shadows?.left ?? -radius} shadow-camera-right={shadows?.right ?? radius} shadow-camera-top={shadows?.top ?? radius} shadow-camera-bottom={shadows?.bottom ?? -radius}
      shadow-camera-near={shadows?.near ?? 0.5} shadow-camera-far={shadows?.far ?? span * 3} />
  </>;
}
