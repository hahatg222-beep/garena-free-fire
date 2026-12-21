import type { WeaponId } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 1.1);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private playFilteredNoise(
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    gainPeak: number
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, startTime);
    filter.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
    }
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, gainPeak), startTime + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(startTime, Math.random() * 0.25, duration + 0.03);
    src.stop(startTime + duration + 0.04);
  }

  private playMechanicalClack(startTime: number, freq: number, amp: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, startTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.48, startTime + 0.032);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq * 1.4, startTime);
    bp.Q.value = 3.2;
    gain.gain.setValueAtTime(Math.max(0.0008, amp), startTime);
    gain.gain.exponentialRampToValueAtTime(0.0005, startTime + 0.038);
    osc.connect(bp);
    bp.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + 0.045);
  }

  public playShot(weaponId: WeaponId, volume = 1): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const v = Math.max(0.05, Math.min(1.2, volume));
    const p = 0.94 + Math.random() * 0.12;

    if (weaponId === 'mp40') {
      // Crisp 9mm rapid SMG snap + light brass bolt clack
      this.playFilteredNoise(now, 0.032, 'highpass', 2400 * p, 900, 0.7, 0.24 * v);
      this.playFilteredNoise(now, 0.095, 'bandpass', 1550 * p, 360, 1.0, 0.22 * v);
      this.playMechanicalClack(now + 0.032, 1680 * p, 0.045 * v);
      this.playSubPunch(now, 215 * p, 58, 0.075, 0.24 * v);
    } else if (weaponId === 'ak47') {
      // Punchy 7.62mm rifle bark + supersonic whip + open-air echo reflection
      this.playFilteredNoise(now, 0.04, 'highpass', 2600 * p, 720, 0.65, 0.30 * v);
      this.playFilteredNoise(now, 0.17, 'lowpass', 2400 * p, 240, 0.85, 0.32 * v);
      this.playFilteredNoise(now + 0.095, 0.24, 'lowpass', 880 * p, 210, 0.7, 0.09 * v);
      this.playMechanicalClack(now + 0.048, 1320 * p, 0.05 * v);
      this.playSubPunch(now, 150 * p, 40, 0.12, 0.34 * v);
    } else if (weaponId === 'm1887') {
      // Thunderous deep double-barrel shotgun blast + outdoor echo + lever/shell clack
      this.playFilteredNoise(now, 0.055, 'highpass', 1900 * p, 420, 0.5, 0.34 * v);
      this.playFilteredNoise(now, 0.32, 'lowpass', 1950 * p, 140, 0.75, 0.42 * v);
      this.playFilteredNoise(now + 0.11, 0.38, 'lowpass', 720 * p, 150, 0.6, 0.14 * v);
      this.playMechanicalClack(now + 0.19, 860 * p, 0.055 * v);
      this.playSubPunch(now, 118 * p, 32, 0.19, 0.44 * v);
    } else {
      // AWM massive supersonic sniper crack + echoing valley tail + bolt action cycle
      this.playFilteredNoise(now, 0.048, 'highpass', 3800 * p, 680, 0.6, 0.38 * v);
      this.playFilteredNoise(now, 0.46, 'lowpass', 3200 * p, 160, 0.8, 0.42 * v);
      this.playFilteredNoise(now + 0.14, 0.58, 'lowpass', 960 * p, 140, 0.65, 0.16 * v);
      this.playFilteredNoise(now + 0.31, 0.45, 'lowpass', 540 * p, 110, 0.6, 0.08 * v);
      this.playSubPunch(now, 132 * p, 34, 0.22, 0.46 * v);
      this.playMechanicalClack(now + 0.46, 1120 * p, 0.06 * v);
      this.playMechanicalClack(now + 0.58, 1480 * p, 0.05 * v);
    }
  }

  private playSubPunch(now: number, startHz: number, endHz: number, dur: number, amp: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, endHz), now + dur);
    gain.gain.setValueAtTime(Math.max(0.001, amp), now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playBuy(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [660, 880, 1175].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  public playRoundGo(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 783.99].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1400;
      const t = now + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playHit(isHeadshot: boolean, isKill: boolean): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isHeadshot ? 'sine' : 'triangle';
    const base = isHeadshot ? 1180 : 620;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(isHeadshot ? 1760 : 320, now + 0.065);
    gain.gain.setValueAtTime(isHeadshot ? 0.2 : 0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isHeadshot ? 0.13 : 0.07));
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + (isHeadshot ? 0.14 : 0.08));

    if (isKill) {
      const kOsc = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(880, now + 0.04);
      kOsc.frequency.setValueAtTime(1320, now + 0.1);
      kGain.gain.setValueAtTime(0.18, now + 0.04);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      kOsc.connect(kGain);
      kGain.connect(this.ctx.destination);
      kOsc.start(now + 0.04);
      kOsc.stop(now + 0.3);
    }
  }

  public playGlooDeploy(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.26);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(850, now);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playPickup(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playReload(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.setValueAtTime(510, now + 0.07);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playHeal(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [440, 554, 659].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.1, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.25);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.27);
    });
  }

  public playHurt(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.14);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playSniperTelegraph(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(1240, now + 0.22);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playVictory(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [392, 523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.78);
    });
  }

  public playDefeat(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [330, 277.18, 220].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 600;
      const t = now + idx * 0.16;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  public playZonePing(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playSkillActivate(kind: 'flash' | 'medic' | 'iron' | 'hawkeye'): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs =
      kind === 'flash'
        ? [520, 780, 1040]
        : kind === 'medic'
          ? [392, 493.88, 659.25]
          : kind === 'iron'
            ? [180, 260, 320]
            : [640, 860, 1180];
    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = kind === 'iron' ? 'triangle' : 'sine';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }
}
