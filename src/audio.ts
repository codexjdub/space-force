export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sfxEnabled = true;
  private musicEnabled = true;
  private starCombo = 0;
  private lastStarTime = 0;
  private lastShotTime = 0;
  private lastHitTime = 0;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicMode: 'hangar' | 'combat' | 'boss' | 'off' = 'off';

  public setSettings(sfx: boolean, music: boolean): void {
    this.sfxEnabled = sfx;
    this.musicEnabled = music;
    if (!music) {
      this.stopMusicLoop();
    } else if (this.musicMode !== 'off' && !this.musicTimer) {
      this.startMusicLoop();
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.musicEnabled && this.musicMode !== 'off' && !this.musicTimer) {
      this.startMusicLoop();
    }
  }

  public setMusicMode(mode: 'hangar' | 'combat' | 'boss' | 'off'): void {
    this.musicMode = mode;
    if (mode === 'off' || !this.musicEnabled) {
      this.stopMusicLoop();
      return;
    }
    if (this.ctx && !this.musicTimer) {
      this.startMusicLoop();
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    const stepMs = 155;
    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running' || this.musicMode === 'off') {
        return;
      }
      this.playMusicStep();
    }, stepMs);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playMusicStep(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const step = this.musicStep++ % 16;

    if (this.musicMode === 'hangar') {
      // Calm deep orbital arpeggio
      const notes = [110, 164.81, 220, 261.63, 196, 164.81, 146.83, 220];
      if (step % 2 === 0) {
        const freq = notes[(step / 2) % notes.length];
        this.synthTone(freq, 'sine', 0.28, 0.028, now, freq * 1.003);
      }
      if (step === 0 || step === 8) {
        this.synthTone(55, 'triangle', 0.9, 0.032, now);
      }
      return;
    }

    // Driving sci-fi synthwave pulse for combat & boss
    const combatBass = [65.41, 65.41, 77.78, 65.41, 87.31, 87.31, 98.0, 77.78];
    const bossBass = [55.0, 55.0, 61.74, 55.0, 73.42, 65.41, 61.74, 58.27];
    const seq = this.musicMode === 'boss' ? bossBass : combatBass;
    const bassFreq = seq[Math.floor(step / 2) % seq.length];

    this.synthTone(
      bassFreq,
      step % 2 === 0 ? 'sawtooth' : 'triangle',
      0.13,
      this.musicMode === 'boss' ? 0.042 : 0.032,
      now,
      bassFreq * 0.98,
      380
    );

    if (step % 4 === 0) {
      // Soft kick thump
      this.synthTone(110, 'sine', 0.11, 0.05, now, 36);
    }
    if (this.musicMode === 'boss' && (step === 2 || step === 6 || step === 10 || step === 14)) {
      // Urgent arp lead
      const lead = [329.63, 392.0, 440.0, 493.88][Math.floor(step / 4) % 4];
      this.synthTone(lead, 'square', 0.09, 0.014, now, lead, 1200);
    }
  }

  private synthTone(
    freq: number,
    type: OscillatorType,
    duration: number,
    gainVal: number,
    startTime: number,
    endFreq?: number,
    lowpassFreq?: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainVal, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    if (lowpassFreq) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(lowpassFreq, startTime);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(this.ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  public playPlayerShot(overdrive = false): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastShotTime < 0.055) return;
    this.lastShotTime = now;
    const pitch = (overdrive ? 960 : 760) + (Math.random() - 0.5) * 90;
    this.synthTone(pitch, 'triangle', 0.065, 0.055, now, 220, 2600);
  }

  public playMissile(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.synthTone(420, 'sawtooth', 0.16, 0.04, now, 180, 1200);
  }

  public playEnemyHit(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastHitTime < 0.04) return;
    this.lastHitTime = now;
    this.synthTone(260 + Math.random() * 70, 'square', 0.035, 0.025, now, 110, 900);
  }

  public playPlayerHit(shielded = false): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (shielded) {
      this.synthTone(520, 'sine', 0.14, 0.07, now, 840);
    } else {
      this.synthTone(165, 'sawtooth', 0.22, 0.12, now, 42, 600);
      this.playNoiseBurst(0.16, 0.11, 500);
    }
  }

  public playExplosion(size: 'small' | 'medium' | 'boss' = 'small'): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dur = size === 'boss' ? 0.85 : size === 'medium' ? 0.36 : 0.2;
    const vol = size === 'boss' ? 0.22 : size === 'medium' ? 0.14 : 0.09;
    const cutoff = size === 'boss' ? 520 : size === 'medium' ? 750 : 1100;
    this.playNoiseBurst(dur, vol, cutoff);
    this.synthTone(size === 'boss' ? 95 : 130, 'sine', dur * 0.85, vol * 0.9, now, 28);
  }

  private playNoiseBurst(duration: number, gainVal: number, cutoff: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playStarPickup(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastStarTime < 0.45) {
      this.starCombo = Math.min(10, this.starCombo + 1);
    } else {
      this.starCombo = 0;
    }
    this.lastStarTime = now;
    const scale = [587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 1975.53, 2093];
    const freq = scale[this.starCombo];
    this.synthTone(freq, 'sine', 0.11, 0.065, now, freq * 1.15);
  }

  public playRescueComplete(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, idx) => {
      this.synthTone(f, 'triangle', 0.22, 0.075, now + idx * 0.055, f * 1.02);
    });
  }

  public playPowerupPickup(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.synthTone(440, 'triangle', 0.12, 0.08, now, 660);
    this.synthTone(660, 'triangle', 0.18, 0.08, now + 0.08, 990);
  }

  public playShieldActivate(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.synthTone(280, 'sine', 0.35, 0.1, now, 680);
    this.synthTone(420, 'triangle', 0.3, 0.06, now + 0.04, 880);
  }

  public playLaserActivate(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.synthTone(220, 'sawtooth', 0.45, 0.085, now, 880, 2200);
    this.synthTone(660, 'sine', 0.5, 0.06, now + 0.05, 520);
  }

  public playMegaBomb(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.synthTone(160, 'sine', 0.85, 0.2, now, 26);
    this.playNoiseBurst(0.75, 0.18, 900);
    this.synthTone(480, 'triangle', 0.35, 0.07, now, 110);
  }

  public playBossWarning(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.38;
      this.synthTone(340, 'sawtooth', 0.24, 0.085, t, 210, 950);
    }
  }

  public playUiClick(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.synthTone(620, 'triangle', 0.05, 0.05, now, 820);
  }

  public playUpgradeBuy(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.synthTone(440, 'triangle', 0.1, 0.075, now, 554.37);
    this.synthTone(554.37, 'triangle', 0.12, 0.075, now + 0.07, 659.25);
    this.synthTone(659.25, 'sine', 0.22, 0.08, now + 0.14, 880);
  }

  public playVictory(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, idx) => {
      this.synthTone(f, 'triangle', 0.32, 0.08, now + idx * 0.09);
    });
  }
}
