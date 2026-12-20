import type { MatchEvent, MatchEventType } from './types.ts';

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
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    const jitter = 0.94 + Math.random() * 0.12;
    osc.frequency.setValueAtTime(Math.max(30, freqStart * jitter), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd * jitter), now + duration);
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
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(1.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  playClick(): void {
    this.playTone(540, 760, 0.07, 'triangle', 0.09);
  }

  playEvent(ev: MatchEvent): void {
    if (this.sfxMuted) return;
    this.playSoundType(ev.type);
  }

  playSoundType(type: MatchEventType): void {
    switch (type) {
      case 'hit_light':
        this.playTone(230, 80, 0.09, 'square', 0.12);
        this.playNoise(0.06, 1200, 0.12);
        break;
      case 'hit_heavy':
        this.playTone(170, 42, 0.18, 'sawtooth', 0.2);
        this.playNoise(0.14, 700, 0.22);
        break;
      case 'block':
        this.playTone(920, 620, 0.1, 'triangle', 0.14);
        this.playTone(1450, 1100, 0.08, 'sine', 0.09);
        break;
      case 'jump':
        this.playTone(260, 520, 0.12, 'sine', 0.09);
        break;
      case 'dash':
        this.playNoise(0.12, 1800, 0.14);
        this.playTone(420, 220, 0.1, 'triangle', 0.07);
        break;
      case 'skill_scissor':
        // Metallic double snip
        this.playTone(1850, 900, 0.07, 'sawtooth', 0.11, 0);
        this.playTone(2150, 1050, 0.08, 'sawtooth', 0.11, 0.07);
        break;
      case 'skill_fart':
        // Hilarious raspy brassy fart sound
        this.playTone(135, 58, 0.34, 'sawtooth', 0.22);
        this.playTone(95, 48, 0.3, 'square', 0.14, 0.04);
        this.playNoise(0.28, 320, 0.16);
        break;
      case 'skill_sprint':
        // Supersonic whoosh
        this.playNoise(0.22, 2400, 0.18);
        this.playTone(340, 980, 0.18, 'sine', 0.12);
        break;
      case 'skill_sing':
        // Bright singing vocal arpeggio
        this.playTone(523, 528, 0.12, 'triangle', 0.14, 0);
        this.playTone(659, 665, 0.12, 'triangle', 0.14, 0.09);
        this.playTone(784, 880, 0.2, 'sine', 0.16, 0.18);
        break;
      case 'skill_mic_buzz':
        // Sharp mic feedback screech
        this.playTone(1720, 1980, 0.26, 'sawtooth', 0.11);
        this.playTone(1745, 1960, 0.26, 'sine', 0.1);
        break;
      case 'skill_cow':
        // Hilarious synthesized cow "MOOO" horn!
        this.playTone(190, 235, 0.14, 'sawtooth', 0.16, 0);
        this.playTone(235, 165, 0.34, 'sawtooth', 0.14, 0.12);
        this.playNoise(0.2, 500, 0.1, 0.05);
        break;
      case 'skill_lottery':
        // Crisp fluttering ticket snap + bright coin chime!
        this.playNoise(0.08, 3000, 0.14, 0);
        this.playTone(880, 1320, 0.1, 'triangle', 0.12, 0.04);
        this.playTone(1320, 1760, 0.14, 'sine', 0.11, 0.11);
        break;
      case 'skill_hypno':
        // Dreamy oscillating hypnosis chime
        this.playTone(540, 320, 0.24, 'sine', 0.14, 0);
        this.playTone(320, 620, 0.24, 'sine', 0.13, 0.12);
        this.playTone(620, 290, 0.26, 'triangle', 0.11, 0.24);
        break;
      case 'skill_bluff_trap':
        // Comic fake-gift trap buzzer/boing!
        this.playTone(440, 880, 0.08, 'triangle', 0.14, 0);
        this.playTone(210, 110, 0.22, 'sawtooth', 0.16, 0.09);
        break;
      case 'skill_lie':
        // Comic boing + sly chime
        this.playTone(320, 740, 0.14, 'sine', 0.14);
        this.playTone(680, 410, 0.12, 'triangle', 0.11, 0.1);
        break;
      case 'skill_tire':
        // Tire screech & low rubber rumble
        this.playTone(880, 1280, 0.18, 'sawtooth', 0.09);
        this.playTone(120, 75, 0.24, 'triangle', 0.18);
        break;
      case 'skill_grandpa':
        // Wooden cane bonk + baby chime
        this.playTone(310, 160, 0.09, 'triangle', 0.16);
        this.playTone(980, 1260, 0.12, 'sine', 0.1, 0.08);
        break;
      case 'skill_bomb':
        // Big cartoon explosion
        this.playTone(130, 32, 0.36, 'sawtooth', 0.24);
        this.playNoise(0.32, 420, 0.28);
        break;
      case 'skill_fangirl':
        // Sparkle whistle + cheerful pop
        this.playTone(780, 1320, 0.14, 'sine', 0.12);
        this.playTone(1040, 1560, 0.14, 'triangle', 0.11, 0.11);
        break;
      case 'skill_aerobics':
        // Groovy disco synth bounce
        this.playTone(220, 440, 0.1, 'square', 0.1, 0);
        this.playTone(330, 660, 0.12, 'square', 0.1, 0.09);
        break;
      case 'skill_yoga':
        // Calm resonant zen bowl
        this.playTone(432, 430, 0.55, 'sine', 0.14);
        this.playTone(864, 860, 0.45, 'sine', 0.07);
        break;
      case 'heal':
        this.playTone(520, 780, 0.15, 'sine', 0.11);
        this.playTone(780, 1040, 0.18, 'sine', 0.11, 0.1);
        break;
      case 'reflect':
        this.playTone(680, 1480, 0.14, 'triangle', 0.15);
        break;
      case 'ult_cast':
        this.playTone(190, 720, 0.3, 'sawtooth', 0.18);
        this.playTone(380, 1140, 0.35, 'triangle', 0.14, 0.08);
        break;
      case 'round_start':
        this.playTone(440, 440, 0.11, 'square', 0.1, 0);
        this.playTone(660, 660, 0.18, 'square', 0.12, 0.12);
        break;
      case 'ko':
        this.playTone(190, 36, 0.55, 'sawtooth', 0.26);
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
        // Celebratory brass horn fanfare!
        this.playTone(523, 523, 0.12, 'sawtooth', 0.11, 0);
        this.playTone(659, 659, 0.12, 'sawtooth', 0.11, 0.11);
        this.playTone(784, 784, 0.12, 'sawtooth', 0.12, 0.22);
        this.playTone(1046, 1046, 0.42, 'triangle', 0.18, 0.34);
        this.playTone(523, 523, 0.42, 'triangle', 0.11, 0.34);
        break;
      case 'defeat':
        // Hilarious descending wah-wah trombone for "Gà vậy ba"!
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
    const bassNotes = this.bgmIntense
      ? [110, 146.8, 110, 164.8, 123.5, 164.8, 146.8, 196]
      : [110, 110, 130.8, 146.8, 110, 110, 164.8, 146.8];
    const leadNotes = this.bgmIntense
      ? [523.25, 659.25, 587.3, 784, 659.25, 880, 784, 659.25]
      : [440, 0, 523.25, 587.3, 659.25, 0, 587.3, 523.25];
    const stepMs = this.bgmIntense ? 155 : 240;
    this.bgmInterval = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const idx = this.bgmStep % bassNotes.length;
      this.playTone(bassNotes[idx], bassNotes[idx] * 0.98, this.bgmIntense ? 0.12 : 0.16, this.bgmIntense ? 'sawtooth' : 'triangle', this.bgmIntense ? 0.032 : 0.035);
      const lead = leadNotes[idx];
      if (lead > 0 && (this.bgmIntense || this.bgmStep % 2 === 0)) {
        this.playTone(lead, lead, 0.1, 'square', this.bgmIntense ? 0.022 : 0.018, 0.03);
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
