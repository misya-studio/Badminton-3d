export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public playUiClick(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.055);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playRacketHit(
    power: number,
    isSmash: boolean,
    isSpecial: boolean,
    isBackhand: boolean,
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const p = Math.max(0.25, Math.min(1.4, power));

    // String pop (tight resonant snap)
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const baseFreq = isSpecial
      ? 360
      : isSmash
        ? 310
        : isBackhand
          ? 440
          : 390;
    osc.type = isSpecial ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(baseFreq * (0.9 + Math.random() * 0.16), now);
    osc.frequency.exponentialRampToValueAtTime(95, now + (isSmash ? 0.11 : 0.075));
    gain.gain.setValueAtTime(0.22 * p, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isSmash ? 0.13 : 0.085));
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);

    // Carbon string crack noise burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isSmash ? 1850 : 2400, now);
      filter.Q.setValueAtTime(isSmash ? 1.4 : 2.5, now);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime((isSmash ? 0.28 : 0.14) * p, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + (isSmash ? 0.1 : 0.055));
      src.connect(filter).connect(nGain).connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.11);
    }

    // Sub-bass boom for smash / special
    if (isSmash || isSpecial) {
      const sub = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(isSpecial ? 145 : 120, now);
      sub.frequency.exponentialRampToValueAtTime(36, now + 0.26);
      sGain.gain.setValueAtTime(isSpecial ? 0.36 : 0.22, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      sub.connect(sGain).connect(this.ctx.destination);
      sub.start(now);
      sub.stop(now + 0.3);
    }
  }

  public playNetTouch(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1600, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.09);
  }

  public playFloorHit(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.08);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playPointChime(playerWon: boolean): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = playerWon ? [523.25, 659.25, 783.99] : [392.0, 329.63];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  }

  public playCrowdCheer(intensity = 0.7): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.linearRampToValueAtTime(1350, now + 0.35);
    filter.Q.setValueAtTime(0.65, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.095 * intensity, now + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 1.0);
  }

  public playEnergyReady(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [587.33, 880, 1174.66].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playLeapLunge(intensity = 0.85): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const vol = Math.max(0.25, Math.min(1.0, intensity));

    // Crisp rubber sneaker push-off squeak on court mat
    const squeak = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    squeak.type = 'sine';
    squeak.frequency.setValueAtTime(2150 + Math.random() * 280, now);
    squeak.frequency.exponentialRampToValueAtTime(1420, now + 0.095);
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.042 * vol, now + 0.014);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.105);
    squeak.connect(sGain).connect(this.ctx.destination);
    squeak.start(now);
    squeak.stop(now + 0.115);

    // Subtle athletic leap air whoosh
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(1120, now + 0.16);
      filter.Q.setValueAtTime(1.2, now);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.068 * vol, now + 0.04);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      src.connect(filter).connect(nGain).connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.26);
    }
  }
}
