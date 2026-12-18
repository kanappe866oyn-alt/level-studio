// Water muffling applies equally to synthesized splashes and target-practice sounds.
const buses = new Map();
let submerged = false;
export function createPlayAudioBus(context) {
  const filter = context.createBiquadFilter(); filter.type = 'lowpass';
  filter.frequency.value = submerged ? 650 : 18000;
  filter.connect(context.destination); buses.set(filter, context); return filter;
}
export function releasePlayAudioBus(filter) { if (filter) { filter.disconnect(); buses.delete(filter); } }
export function setPlayAudioSubmerged(value) {
  if (submerged === value) return;
  submerged = value;
  for (const [filter, context] of buses) if (context.state !== 'closed') filter.frequency.setTargetAtTime(value ? 650 : 18000, context.currentTime, 0.12);
}
