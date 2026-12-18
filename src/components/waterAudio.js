// All play audio routes through the same low-pass bus, ready for swimming tasks 12/13.
import { createPlayAudioBus, releasePlayAudioBus, setPlayAudioSubmerged } from './playAudioBus.js';
export function createWaterAudio() {
  let context, filter;
  const open = () => {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    if (!context) {
      context = new Audio(); filter = createPlayAudioBus(context);
    }
    if (context.state === 'suspended') void context.resume().catch(() => {});
    return true;
  };
  return {
    play(kind) {
      try {
        if (!open()) return;
        const moving = kind === 'swim' || kind === 'step';
        const now = context.currentTime, duration = moving ? 0.22 : 0.48;
        const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate), data = buffer.getChannelData(0);
        // A falling wash of noise: no sound file or network request.
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2);
        const source = context.createBufferSource(), gain = context.createGain(), splash = context.createBiquadFilter();
        source.buffer = buffer; splash.type = 'lowpass';
        splash.frequency.setValueAtTime(kind === 'water' ? 3200 : kind === 'step' ? 1800 : 950, now);
        splash.frequency.exponentialRampToValueAtTime(180, now + duration);
        gain.gain.setValueAtTime(moving ? 0.055 : 0.16, now); gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        source.connect(splash); splash.connect(gain); gain.connect(filter);
        source.onended = () => { source.disconnect(); splash.disconnect(); gain.disconnect(); };
        source.start(now);
      } catch { /* Visual feedback works without audio. */ }
    },
    setSubmerged(value) {
      setPlayAudioSubmerged(value);
    },
    dispose() { setPlayAudioSubmerged(false); releasePlayAudioBus(filter); if (context && context.state !== 'closed') void context.close().catch(() => {}); context = null; filter = null; },
  };
}
