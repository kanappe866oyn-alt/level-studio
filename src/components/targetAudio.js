// Quiet synthesized practice sounds; no downloaded audio and one context per play.
import { createPlayAudioBus, releasePlayAudioBus } from './playAudioBus.js';
export function createTargetAudio() {
  let context, bus;
  return {
    play(hit) {
      try {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        if (!context) { context = new Audio(); bus = createPlayAudioBus(context); }
        if (context.state === 'suspended') void context.resume().catch(() => {});
        const now = context.currentTime;
        const tone = (frequency, end, volume, duration, type) => {
          const oscillator = context.createOscillator(), gain = context.createGain();
          oscillator.type = type;
          oscillator.frequency.setValueAtTime(frequency, now);
          oscillator.frequency.exponentialRampToValueAtTime(end, now + duration);
          gain.gain.setValueAtTime(volume, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
          oscillator.connect(gain); gain.connect(bus);
          oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
          oscillator.start(now); oscillator.stop(now + duration);
        };
        tone(150, 45, 0.035, 0.09, 'triangle');
        if (hit) tone(1500, 750, 0.025, 0.13, 'sine');
      } catch { /* Audio unavailable: visual feedback still works. */ }
    },
    dispose() { releasePlayAudioBus(bus); if (context && context.state !== 'closed') void context.close().catch(() => {}); context = null; bus = null; },
  };
}
