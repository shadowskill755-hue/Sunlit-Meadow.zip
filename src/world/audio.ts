export interface WorldAudio {
  setMuted: (muted: boolean) => void;
  isMuted: () => boolean;
  unlock: () => void;
  updateAmbience: (waterfallDist: number, active: boolean) => void;
  playStep: (onWood: boolean) => void;
  playDoor: (open: boolean) => void;
  playJump: () => void;
  dispose: () => void;
}

export function createWorldAudio(): WorldAudio {
  let ctx: AudioContext | null = null;
  let muted = false;
  let waterGain: GainNode | null = null;
  let windGain: GainNode | null = null;
  let unlocked = false;

  const ensureContext = () => {
    if (ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();

    // Create 2-second looping pink-ish noise buffer for waterfall & breeze ambience
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      output[i] = (b0 + b1 + b2 + white * 0.12) * 0.25;
    }

    // Waterfall rush loop (bandpass/lowpass)
    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = noiseBuffer;
    waterSrc.loop = true;
    const waterFilter = ctx.createBiquadFilter();
    waterFilter.type = 'lowpass';
    waterFilter.frequency.value = 680;
    waterGain = ctx.createGain();
    waterGain.gain.value = 0;
    waterSrc.connect(waterFilter).connect(waterGain).connect(ctx.destination);
    waterSrc.start();

    // Gentle forest breeze loop
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.4;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter).connect(windGain).connect(ctx.destination);
    windSrc.start();
  };

  const unlock = () => {
    ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    unlocked = true;
  };

  return {
    setMuted: (m: boolean) => {
      muted = m;
      if (muted && ctx && waterGain && windGain) {
        waterGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
        windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      }
    },
    isMuted: () => muted,
    unlock,
    updateAmbience: (waterfallDist: number, active: boolean) => {
      if (!ctx || !waterGain || !windGain || !unlocked) return;
      if (muted || !active) {
        waterGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
        windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
        return;
      }
      const wfVol = Math.max(0, 1 - waterfallDist / 95) * 0.18;
      waterGain.gain.setTargetAtTime(wfVol, ctx.currentTime, 0.15);
      windGain.gain.setTargetAtTime(0.032, ctx.currentTime, 0.25);
    },
    playStep: (onWood: boolean) => {
      if (!ctx || muted || !unlocked) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = onWood ? 'triangle' : 'sine';
      const pitch = (onWood ? 155 : 95) * (0.92 + Math.random() * 0.16);
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.07);
      gain.gain.setValueAtTime(onWood ? 0.08 : 0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.085);
    },
    playDoor: (open: boolean) => {
      if (!ctx || muted || !unlocked) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(open ? 120 : 175, now);
      osc.frequency.exponentialRampToValueAtTime(open ? 210 : 95, now + 0.22);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 480;
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    },
    playJump: () => {
      if (!ctx || muted || !unlocked) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(310, now + 0.11);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    },
    dispose: () => {
      if (ctx) {
        void ctx.close();
        ctx = null;
      }
    },
  };
}
