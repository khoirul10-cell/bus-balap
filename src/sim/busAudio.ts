export interface BusAudioController {
  setEnabled: (enabled: boolean) => void;
  updateEngine: (speedKmh: number, throttle: number, isBraking: boolean) => void;
  playCheckpointChime: () => void;
  dispose: () => void;
}

export function createBusAudio(): BusAudioController {
  let ctx: AudioContext | null = null;
  let engineOsc: OscillatorNode | null = null;
  let subOsc: OscillatorNode | null = null;
  let engineGain: GainNode | null = null;
  let filterNode: BiquadFilterNode | null = null;
  let enabled = false;
  let prevBraking = false;

  const ensureContext = (): void => {
    if (ctx || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    engineOsc = ctx.createOscillator();
    subOsc = ctx.createOscillator();
    filterNode = ctx.createBiquadFilter();
    engineGain = ctx.createGain();

    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 46;
    subOsc.type = 'triangle';
    subOsc.frequency.value = 23;

    filterNode.type = 'lowpass';
    filterNode.frequency.value = 180;
    filterNode.Q.value = 2.2;

    engineGain.gain.value = 0;

    engineOsc.connect(filterNode);
    subOsc.connect(filterNode);
    filterNode.connect(engineGain);
    engineGain.connect(ctx.destination);

    engineOsc.start();
    subOsc.start();
  };

  const setEnabled = (next: boolean): void => {
    enabled = next;
    if (next) {
      ensureContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume();
      }
    } else if (engineGain && ctx) {
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
    }
  };

  const updateEngine = (speedKmh: number, throttle: number, isBraking: boolean): void => {
    if (!enabled || !ctx || !engineOsc || !subOsc || !engineGain || !filterNode) return;
    if (ctx.state === 'suspended') return;

    const now = ctx.currentTime;
    const speedRatio = Math.min(1, speedKmh / 88);
    const freq = 42 + speedRatio * 74 + Math.abs(throttle) * 14;
    engineOsc.frequency.setTargetAtTime(freq, now, 0.08);
    subOsc.frequency.setTargetAtTime(freq * 0.5, now, 0.08);
    filterNode.frequency.setTargetAtTime(160 + speedRatio * 340 + Math.abs(throttle) * 120, now, 0.08);
    engineGain.gain.setTargetAtTime(0.035 + speedRatio * 0.035, now, 0.08);

    // Subtle air-brake release chirp on brake engage
    if (isBraking && !prevBraking && speedKmh > 12) {
      const hissGain = ctx.createGain();
      const hissOsc = ctx.createOscillator();
      hissOsc.type = 'triangle';
      hissOsc.frequency.setValueAtTime(520, now);
      hissOsc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
      hissGain.gain.setValueAtTime(0.025, now);
      hissGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      hissOsc.connect(hissGain);
      hissGain.connect(ctx.destination);
      hissOsc.start(now);
      hissOsc.stop(now + 0.16);
    }
    prevBraking = isBraking;
  };

  const playCheckpointChime = (): void => {
    if (!enabled || !ctx || ctx.state === 'suspended') return;
    const now = ctx.currentTime;
    const freqs = [587.33, 880]; // D5 -> A5
    freqs.forEach((f, idx) => {
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.09);
      g.gain.setValueAtTime(0.0001, now + idx * 0.09);
      g.gain.linearRampToValueAtTime(0.06, now + idx * 0.09 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.25);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.28);
    });
  };

  const dispose = (): void => {
    try {
      engineOsc?.stop();
      subOsc?.stop();
      void ctx?.close();
    } catch {
      // Ignore already-closed audio context errors
    }
    ctx = null;
    engineOsc = null;
    subOsc = null;
    engineGain = null;
    filterNode = null;
  };

  return {
    setEnabled,
    updateEngine,
    playCheckpointChime,
    dispose,
  };
}
