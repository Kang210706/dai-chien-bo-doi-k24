import { getSkinDef } from './skins.ts';
import type { FighterId, MatchEvent, MatchEventType, SkinDef, SkinId } from './types.ts';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private bgmMuted = false;
  private sfxMuted = false;
  private bgmInterval: number | null = null;
  private bgmStep = 0;
  private bgmIntense = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  setMuted(mute: boolean): void {
    this.muted = mute;
    if (mute) {
      this.stopBgm();
    }
  }

  setBgmMuted(mute: boolean): void {
    this.bgmMuted = mute;
    if (mute) this.stopBgm();
    else if (!this.muted) this.startBgm();
  }

  setSfxMuted(mute: boolean): void {
    this.sfxMuted = mute;
  }

  isBgmMuted(): boolean {
    return this.bgmMuted;
  }

  isSfxMuted(): boolean {
    return this.sfxMuted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.14,
    delay = 0,
    exactPitch = false
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    const jitter = exactPitch ? 1 : 0.94 + Math.random() * 0.12;
    const f0 = Math.min(8000, Math.max(30, freqStart * jitter));
    const f1 = Math.min(8000, Math.max(30, freqEnd * jitter));
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f1, now + duration);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  private playNoise(duration: number, filterFreq: number, gainVal = 0.18, delay = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(Math.min(10000, Math.max(80, filterFreq)), now);
    filter.Q.setValueAtTime(1.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  private playSkinStinger(skin: SkinDef, baseFreq: number, delay = 0.03): void {
    const p = skin.pitchMult;
    const harm = skin.accentHarmonic ?? 1.5;
    if (skin.sfxStyle === 'royal_chime') {
      this.playTone(baseFreq * p * harm, baseFreq * p * harm * 1.25, 0.14, 'sine', 0.065, delay);
    } else if (skin.sfxStyle === 'cyber_synth') {
      this.playTone(baseFreq * p * 1.8, baseFreq * p * 0.7, 0.1, 'square', 0.055, delay);
    } else if (skin.sfxStyle === 'brass_comedy') {
      this.playTone(baseFreq * p * 0.85, baseFreq * p * 1.35, 0.11, 'sawtooth', 0.06, delay);
    } else if (skin.sfxStyle === 'heavy_bass') {
      this.playTone(baseFreq * p * 0.5, 42, 0.14, 'triangle', 0.11, delay);
    }
  }

  playClick(): void {
    this.playTone(540, 760, 0.07, 'triangle', 0.09);
  }

  playEvent(ev: MatchEvent): void {
    if (this.sfxMuted) return;
    this.playSoundType(ev.type, ev.fighterId, ev.skinId);
  }

  playSoundType(type: MatchEventType, fighterId?: FighterId, skinId?: SkinId): void {
    if (this.sfxMuted) return;
    const skin = fighterId ? getSkinDef(fighterId, skinId) : null;
    const p = skin ? skin.pitchMult : 1.0;
    const w: OscillatorType = skin ? skin.oscWave : 'triangle';
    const harm = skin?.accentHarmonic ?? 1.5;

    switch (type) {
      case 'hit_light':
        this.playTone(230 * p, 80 * p, 0.09, skin ? w : 'square', 0.12);
        this.playNoise(0.06, 1200 * p, 0.12);
        if (skin && skin.id !== 'default') {
          this.playTone(320 * p * harm, 190 * p, 0.05, 'sine', 0.045, 0.01);
        }
        break;
      case 'hit_heavy':
        this.playTone(170 * p, 42 * Math.max(0.75, p), 0.18, skin ? w : 'sawtooth', 0.2);
        this.playNoise(0.14, 700 * p, 0.22);
        if (skin && skin.id !== 'default') {
          this.playSkinStinger(skin, 280, 0.02);
        }
        break;
      case 'block':
        this.playTone(920 * p, 620 * p, 0.1, 'triangle', 0.14);
        this.playTone(1450 * p, 1100 * p, 0.08, 'sine', 0.09);
        break;
      case 'jump':
        this.playTone(260 * p, 520 * p, 0.12, skin?.sfxStyle === 'cyber_synth' ? 'square' : 'sine', 0.09);
        break;
      case 'dash':
        this.playNoise(0.12, 1800 * p, 0.14);
        this.playTone(420 * p, 220 * p, 0.1, w, 0.07);
        break;
      case 'skill_scissor':
        this.playTone(1850 * p, 900 * p, 0.07, skin ? w : 'sawtooth', 0.11, 0);
        this.playTone(2150 * p, 1050 * p, 0.08, skin ? w : 'sawtooth', 0.11, 0.07);
        if (skin) this.playSkinStinger(skin, 620, 0.05);
        break;
      case 'skill_fart':
        this.playTone(135 * p, 58 * p, 0.34, skin ? w : 'sawtooth', 0.22);
        this.playTone(95 * p, 48 * p, 0.3, 'square', 0.14, 0.04);
        this.playNoise(0.28, 320 * p, 0.16);
        if (skin) this.playSkinStinger(skin, 180, 0.08);
        break;
      case 'skill_sprint':
        this.playNoise(0.22, 2400 * p, 0.18);
        this.playTone(340 * p, 980 * p, 0.18, skin ? w : 'sine', 0.12);
        if (skin) this.playSkinStinger(skin, 440, 0.04);
        break;
      case 'skill_sing':
        this.playTone(523 * p, 528 * p, 0.12, w, 0.14, 0);
        this.playTone(659 * p, 665 * p, 0.12, w, 0.14, 0.09);
        this.playTone(784 * p, 880 * p, 0.2, 'sine', 0.16, 0.18);
        break;
      case 'skill_mic_buzz':
        this.playTone(1720 * p, 1980 * p, 0.26, skin ? w : 'sawtooth', 0.11);
        this.playTone(1745 * p, 1960 * p, 0.26, 'sine', 0.1);
        break;
      case 'skill_cow':
        this.playTone(190 * p, 235 * p, 0.14, skin ? w : 'sawtooth', 0.16, 0);
        this.playTone(235 * p, 165 * p, 0.34, skin ? w : 'sawtooth', 0.14, 0.12);
        this.playNoise(0.2, 500 * p, 0.1, 0.05);
        if (skin) this.playSkinStinger(skin, 340, 0.06);
        break;
      case 'skill_lottery':
        this.playNoise(0.08, 3000 * p, 0.14, 0);
        this.playTone(880 * p, 1320 * p, 0.1, w, 0.12, 0.04);
        this.playTone(1320 * p, 1760 * p, 0.14, 'sine', 0.11, 0.11);
        if (skin) this.playSkinStinger(skin, 540, 0.08);
        break;
      case 'skill_hypno':
        this.playTone(540 * p, 320 * p, 0.24, 'sine', 0.14, 0);
        this.playTone(320 * p, 620 * p, 0.24, 'sine', 0.13, 0.12);
        this.playTone(620 * p, 290 * p, 0.26, w, 0.11, 0.24);
        break;
      case 'skill_bluff_trap':
        this.playTone(440 * p, 880 * p, 0.08, w, 0.14, 0);
        this.playTone(210 * p, 110 * p, 0.22, 'sawtooth', 0.16, 0.09);
        break;
      case 'skill_lie':
        this.playTone(320 * p, 740 * p, 0.14, skin ? w : 'sine', 0.14);
        this.playTone(680 * p, 410 * p, 0.12, 'triangle', 0.11, 0.1);
        if (skin) this.playSkinStinger(skin, 480, 0.06);
        break;
      case 'skill_tire':
        this.playTone(880 * p, 1280 * p, 0.18, skin ? w : 'sawtooth', 0.09);
        this.playTone(120 * p, 75 * p, 0.24, 'triangle', 0.18);
        if (skin) this.playSkinStinger(skin, 260, 0.04);
        break;
      case 'skill_grandpa':
        this.playTone(310 * p, 160 * p, 0.09, w, 0.16);
        this.playTone(980 * p, 1260 * p, 0.12, 'sine', 0.1, 0.08);
        if (skin) this.playSkinStinger(skin, 520, 0.07);
        break;
      case 'skill_bomb':
        this.playTone(130 * p, 32, 0.36, skin ? w : 'sawtooth', 0.24);
        this.playNoise(0.32, 420 * p, 0.28);
        if (skin) this.playSkinStinger(skin, 300, 0.04);
        break;
      case 'skill_fangirl':
        this.playTone(780 * p, 1320 * p, 0.14, skin ? w : 'sine', 0.12);
        this.playTone(1040 * p, 1560 * p, 0.14, 'triangle', 0.11, 0.11);
        if (skin) this.playSkinStinger(skin, 660, 0.06);
        break;
      case 'skill_aerobics':
        this.playTone(220 * p, 440 * p, 0.1, skin ? w : 'square', 0.1, 0);
        this.playTone(330 * p, 660 * p, 0.12, skin ? w : 'square', 0.1, 0.09);
        if (skin) this.playSkinStinger(skin, 420, 0.08);
        break;
      case 'skill_yoga':
        this.playTone(432 * p, 430 * p, 0.55, 'sine', 0.14);
        this.playTone(432 * p * harm, 430 * p * harm, 0.45, 'sine', 0.07);
        break;
      case 'heal':
        this.playTone(520 * p, 780 * p, 0.15, 'sine', 0.11);
        this.playTone(780 * p, 1040 * p, 0.18, 'sine', 0.11, 0.1);
        break;
      case 'reflect':
        this.playTone(680 * p, 1480 * p, 0.14, w, 0.15);
        break;
      case 'ult_cast':
        this.playTone(190 * p, 720 * p, 0.3, skin ? w : 'sawtooth', 0.18);
        this.playTone(380 * p, 1140 * p, 0.35, 'triangle', 0.14, 0.08);
        if (skin) {
          this.playSkinStinger(skin, 520, 0.1);
          this.playSkinStinger(skin, 780, 0.22);
        }
        break;
      case 'round_start':
        this.playTone(440, 440, 0.11, 'square', 0.1, 0);
        this.playTone(660, 660, 0.18, 'square', 0.12, 0.12);
        break;
      case 'ko':
        this.playTone(190 * p, 36, 0.55, 'sawtooth', 0.26);
        this.playNoise(0.42, 480, 0.26);
        break;
      case 'clash':
        this.playTone(1240, 260, 0.16, 'sawtooth', 0.19);
        this.playTone(1880, 920, 0.12, 'triangle', 0.15, 0.02);
        this.playNoise(0.14, 2400, 0.2);
        break;
      case 'item_pickup':
        this.playTone(660, 990, 0.09, 'triangle', 0.13, 0);
        this.playTone(990, 1320, 0.12, 'sine', 0.13, 0.07);
        this.playTone(1320, 1760, 0.16, 'sine', 0.12, 0.14);
        break;
      case 'hazard_warn':
        this.playTone(860, 620, 0.12, 'square', 0.09, 0);
        this.playTone(860, 620, 0.12, 'square', 0.09, 0.18);
        break;
      case 'victory':
        this.playTone(523 * p, 523 * p, 0.12, 'sawtooth', 0.11, 0);
        this.playTone(659 * p, 659 * p, 0.12, 'sawtooth', 0.11, 0.11);
        this.playTone(784 * p, 784 * p, 0.12, 'sawtooth', 0.12, 0.22);
        this.playTone(1046 * p, 1046 * p, 0.42, 'triangle', 0.18, 0.34);
        this.playTone(523 * p, 523 * p, 0.42, 'triangle', 0.11, 0.34);
        break;
      case 'defeat':
        this.playTone(392, 370, 0.22, 'sawtooth', 0.13, 0);
        this.playTone(370, 349, 0.22, 'sawtooth', 0.13, 0.24);
        this.playTone(349, 329, 0.24, 'sawtooth', 0.13, 0.48);
        this.playTone(311, 220, 0.55, 'sawtooth', 0.15, 0.74);
        break;
    }
  }

  private restartBgmLoop(): void {
    this.stopBgm();
    if (this.muted || this.bgmMuted || typeof window === 'undefined') return;
    const bassLine = [
      174.6, 0, 261.6, 0, 174.6, 0, 220.0, 233.1,
      233.1, 0, 174.6, 0, 130.8, 0, 146.8, 164.8,
      174.6, 0, 261.6, 0, 220.0, 0, 196.0, 174.6,
      146.8, 0, 220.0, 0, 130.8, 164.8, 196.0, 0,
    ];
    const leadLine = [
      523.3, 587.3, 523.3, 0, 698.5, 0, 659.3, 587.3,
      523.3, 466.2, 440.0, 0, 587.3, 523.3, 466.2, 0,
      523.3, 659.3, 698.5, 0, 784.0, 880.0, 784.0, 698.5,
      659.3, 587.3, 523.3, 659.3, 698.5, 0, 523.3, 0,
    ];
    const woodblocks = [0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1];
    const pitchMult = this.bgmIntense ? 1.1225 : 1.0;
    const stepMs = this.bgmIntense ? 104 : 144;

    this.bgmInterval = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const step = this.bgmStep % 32;
      const barStep = step % 16;

      if (barStep % 4 === 0) {
        this.playTone(150, 44, 0.085, 'sine', this.bgmIntense ? 0.085 : 0.07, 0, true);
      }

      if (barStep % 2 === 1) {
        this.playNoise(0.028, 5600, this.bgmIntense ? 0.032 : 0.022);
      }

      if (woodblocks[barStep]) {
        const wf = barStep % 4 === 2 ? 980 : 760;
        this.playTone(wf * pitchMult, wf * 0.92 * pitchMult, 0.04, 'triangle', 0.032, 0, true);
      }

      const bass = bassLine[step];
      if (bass > 0) {
        this.playTone(
          bass * 0.96 * pitchMult,
          bass * pitchMult,
          this.bgmIntense ? 0.1 : 0.13,
          'triangle',
          this.bgmIntense ? 0.078 : 0.07,
          0,
          true
        );
      }

      const lead = leadLine[step];
      if (lead > 0) {
        const freq = lead * pitchMult;
        this.playTone(freq, freq * 0.995, 0.095, 'triangle', this.bgmIntense ? 0.056 : 0.048, 0.01, true);
        if (barStep % 4 === 0) {
          this.playTone(freq * 1.5, freq * 1.5, 0.055, 'sine', 0.018, 0.012, true);
        }
      }

      if (step === 15) {
        this.playTone(420 * pitchMult, 1020 * pitchMult, 0.11, 'sine', 0.038, 0.02, true);
      } else if (step === 31) {
        this.playTone(280 * pitchMult, 580 * pitchMult, 0.07, 'sawtooth', 0.028, 0, true);
        this.playTone(580 * pitchMult, 250 * pitchMult, 0.09, 'sawtooth', 0.026, 0.06, true);
      }

      this.bgmStep += 1;
    }, stepMs);
  }

  setBgmIntensity(intense: boolean): void {
    if (this.bgmIntense === intense) return;
    this.bgmIntense = intense;
    if (this.bgmInterval !== null) {
      this.restartBgmLoop();
    }
  }

  startBgm(): void {
    if (this.muted || this.bgmMuted || this.bgmInterval !== null || typeof window === 'undefined') return;
    this.restartBgmLoop();
  }

  stopBgm(): void {
    if (this.bgmInterval !== null) {
      clearInterval(this.bgmInterval);
      this.bgmInterval = null;
    }
  }
}

export const soundEngine = new SoundEngine();
