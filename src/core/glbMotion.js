// (2026-12-19) The moving mechanisms of a GLB copy as one looping animation clip 「動く部品」 (render/motionPose.js has
// the motion rule). Blender plays it when the file is opened; Unity plays it with a glTF importer (glTFast, UnityGLTF).
import { AnimationClip, VectorKeyframeTrack, QuaternionKeyframeTrack } from 'three';
import { bakeMotion, LOOP } from '../diorama/render/motionPose.js';

// root: the export copy of the stage. Every group drawn by AnimatedGroup carries userData.motion; each that repeats by
// itself gets tracks. Returns { clip, moving } (clip null when nothing moves). The groups are made visible (a folded
// platform caught at the moment of export would otherwise be left out of the file) and lose the editor-only data.
export function stageMotionClip(root, loop = LOOP) {
  const tracks = [];
  let moving = 0;
  const found = [];
  root.traverse(o => { if (o.userData?.motion) found.push(o); });
  for (const o of found) {
    const { anim, ry } = o.userData.motion;
    delete o.userData.motion;
    const baked = bakeMotion(anim, ry, loop);
    if (!baked) continue;
    o.visible = true;
    // a name the file keeps, after the piece the mechanism belongs to (Blender / Unity show it)
    let owner = o.parent; while (owner && !owner.name) owner = owner.parent;
    o.name = `${owner?.name ? owner.name.replace(/^\[diorama\]_/, '') : '動く部品'}の動き`;
    const times = Array.from(baked.times);
    if (baked.position) tracks.push(new VectorKeyframeTrack(`${o.uuid}.position`, times, Array.from(baked.position)));
    if (baked.quaternion) tracks.push(new QuaternionKeyframeTrack(`${o.uuid}.quaternion`, times, Array.from(baked.quaternion)));
    if (baked.scale) tracks.push(new VectorKeyframeTrack(`${o.uuid}.scale`, times, Array.from(baked.scale)));
    moving++;
  }
  return { clip: tracks.length ? new AnimationClip('動く部品', loop, tracks) : null, moving };
}
