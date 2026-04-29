import { FruitType, GameEvent } from './types';

class AudioManager {
  private ctx: AudioContext | null = null;
  private splatBuffer: AudioBuffer | null = null;
  private splatLoading = false;

  private getCtx(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.loadSplat();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  /** Pre-load the splat mp3 into an AudioBuffer */
  private async loadSplat() {
    if (this.splatLoading || this.splatBuffer) return;
    this.splatLoading = true;
    try {
      const resp = await fetch('/splat.mp3');
      const arrayBuf = await resp.arrayBuffer();
      this.splatBuffer = await this.getCtx().decodeAudioData(arrayBuf);
    } catch {
      // Fall back to procedural if load fails
      this.splatBuffer = null;
    }
    this.splatLoading = false;
  }

  /** Create a noise buffer */
  private noiseBuffer(duration: number): AudioBuffer {
    const ctx = this.getCtx();
    const size = Math.ceil(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /**
   * Blade swoosh — sharp bandpassed noise sweep,
   * similar to the real Fruit Ninja blade sound.
   * Pitch sweeps high→low quickly for that cutting feel.
   */
  playSlice(fruitType?: FruitType, combo = 1) {
    const ctx = this.getCtx();
    const t = ctx.currentTime;
    const fruitProfiles: Record<FruitType, { bandStart: number; bandEnd: number; toneStart: number; toneEnd: number; splatRate: [number, number] }> = {
      watermelon: { bandStart: 3200, bandEnd: 700, toneStart: 920, toneEnd: 220, splatRate: [0.82, 1.02] },
      apple: { bandStart: 4200, bandEnd: 900, toneStart: 1350, toneEnd: 360, splatRate: [0.96, 1.18] },
      orange: { bandStart: 4500, bandEnd: 980, toneStart: 1480, toneEnd: 420, splatRate: [1.02, 1.24] },
      banana: { bandStart: 3600, bandEnd: 760, toneStart: 1080, toneEnd: 280, splatRate: [0.9, 1.08] },
      kiwi: { bandStart: 3900, bandEnd: 820, toneStart: 1220, toneEnd: 320, splatRate: [0.88, 1.12] },
    };
    const profile = fruitType ? fruitProfiles[fruitType] : fruitProfiles.apple;
    const comboBoost = Math.min(Math.max(combo - 1, 0) * 0.04, 0.16);

    // Layer 1: Bandpassed noise swoosh (the sharp "shhk")
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer(0.15);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(profile.bandStart, t);
    bp.frequency.exponentialRampToValueAtTime(profile.bandEnd, t + 0.12);
    bp.Q.value = 2.5;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.45 + comboBoost, t);
    noiseGain.gain.setValueAtTime(0.45 + comboBoost, t + 0.02);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);

    noise.connect(bp).connect(noiseGain).connect(ctx.destination);
    noise.start(t);
    noise.stop(t + 0.15);

    // Layer 2: Quick tonal swipe (adds the "blade ring")
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(profile.toneStart, t);
    osc.frequency.exponentialRampToValueAtTime(profile.toneEnd, t + 0.08);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.12 + comboBoost * 0.5, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);

    osc.connect(oscGain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  /** Fruit splat — plays the cartoon splat mp3, with slight random pitch variation */
  playSplat(fruitType?: FruitType, combo = 1) {
    const ctx = this.getCtx();
    const fruitRate: Record<FruitType, [number, number]> = {
      watermelon: [0.82, 1.02],
      apple: [0.96, 1.18],
      orange: [1.02, 1.24],
      banana: [0.9, 1.08],
      kiwi: [0.88, 1.12],
    };
    const [minRate, maxRate] = fruitType ? fruitRate[fruitType] : [0.92, 1.14];
    const comboGainBoost = Math.min(Math.max(combo - 1, 0) * 0.06, 0.2);

    if (this.splatBuffer) {
      const source = ctx.createBufferSource();
      source.buffer = this.splatBuffer;
      source.playbackRate.value = minRate + Math.random() * (maxRate - minRate);

      const gain = ctx.createGain();
      gain.gain.value = 0.6 + comboGainBoost;

      source.connect(gain).connect(ctx.destination);
      source.start();
    }
  }

  /** Heavy bomb explosion — low rumble + distorted burst + debris */
  playBomb() {
    const ctx = this.getCtx();
    const t = ctx.currentTime;

    // Layer 1: Deep rumble
    const rumble = ctx.createOscillator();
    rumble.type = 'sawtooth';
    rumble.frequency.setValueAtTime(60, t);
    rumble.frequency.exponentialRampToValueAtTime(15, t + 0.5);

    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.5, t);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

    // Distortion via waveshaper for crunch
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i / 128) - 1;
      curve[i] = (Math.PI + 4) * x / (Math.PI + 4 * Math.abs(x));
    }
    shaper.curve = curve;

    rumble.connect(shaper).connect(rumbleGain).connect(ctx.destination);
    rumble.start(t);
    rumble.stop(t + 0.5);

    // Layer 2: Impact burst noise
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer(0.25);

    const bp = ctx.createBiquadFilter();
    bp.type = 'lowpass';
    bp.frequency.setValueAtTime(2000, t);
    bp.frequency.exponentialRampToValueAtTime(200, t + 0.2);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.5, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

    noise.connect(bp).connect(noiseGain).connect(ctx.destination);
    noise.start(t);
    noise.stop(t + 0.25);

    // Layer 3: Sub-bass punch
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(80, t);
    sub.frequency.exponentialRampToValueAtTime(20, t + 0.15);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.6, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

    sub.connect(subGain).connect(ctx.destination);
    sub.start(t);
    sub.stop(t + 0.2);
  }

  /** Ascending 8-bit chime for combos */
  playCombo() {
    const ctx = this.getCtx();
    const t = ctx.currentTime;

    const play = (freq: number, delay: number) => {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = freq;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, t + delay);
      gain.gain.linearRampToValueAtTime(0.12, t + delay + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.12);

      osc.connect(gain).connect(ctx.destination);
      osc.start(t + delay);
      osc.stop(t + delay + 0.12);
    };

    play(520, 0);
    play(660, 0.06);
    play(784, 0.12);
  }

  /** Process game events and play corresponding sounds */
  handleEvents(events: GameEvent[]) {
    for (const event of events) {
      switch (event.type) {
        case 'slice':
          this.playSlice(event.fruitType, event.combo);
          this.playSplat(event.fruitType, event.combo);
          break;
        case 'bomb':
          this.playBomb();
          break;
        case 'combo':
          this.playCombo();
          break;
      }
    }
  }
}

export const audioManager = new AudioManager();
