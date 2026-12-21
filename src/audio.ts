import type { VisualStyle } from './types';

export type RadioCalloutId =
  | 'launch'
  | 'miniBoss'
  | 'convoy'
  | 'bossWarning'
  | 'bossPhase2'
  | 'shield'
  | 'laser'
  | 'bomb'
  | 'overdrive'
  | 'allRescued'
  | 'victory'
  | 'dreadnought';

const RADIO_CALLOUTS: Record<RadioCalloutId, { text: string; priority: 'high' | 'normal' }> = {
  launch: { text: 'All systems online.', priority: 'normal' },
  miniBoss: { text: 'Caution. Sector ace detected.', priority: 'high' },
  convoy: { text: 'Golden supply convoy spotted.', priority: 'normal' },
  bossWarning: { text: 'Warning. Capital hostile approaching.', priority: 'high' },
  bossPhase2: { text: 'Hostile core exposed.', priority: 'high' },
  shield: { text: 'Shield online.', priority: 'normal' },
  laser: { text: 'Orbital laser firing.', priority: 'normal' },
  bomb: { text: 'Mega bomb deployed.', priority: 'high' },
  overdrive: { text: 'Overdrive engaged.', priority: 'normal' },
  allRescued: { text: 'All crew rescued.', priority: 'high' },
  victory: { text: 'Sector secured.', priority: 'high' },
  dreadnought: { text: 'Capital warship below. Destroy its turrets.', priority: 'high' },
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sfxEnabled = true;
  private musicEnabled = true;
  private voiceEnabled = true;
  private visualStyle: VisualStyle = '3d';
  private starCombo = 0;
  private lastStarTime = 0;
  private grazeStreak = 0;
  private lastGrazeTime = 0;
  private lastShotTime = 0;
  private lastHitTime = 0;
  private lastVoiceTime = 0;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicMode: 'hangar' | 'combat' | 'boss' | 'off' = 'off';

  public setVisualStyle(style: VisualStyle): void {
    this.visualStyle = style;
  }

  public setSettings(sfx: boolean, music: boolean, voice?: boolean): void {
    this.sfxEnabled = sfx;
    this.musicEnabled = music;
    if (voice !== undefined) {
      this.voiceEnabled = voice;
      if (!voice) this.stopAnnouncer();
    }
    if (!music) {
      this.stopMusicLoop();
    } else if (this.musicMode !== 'off' && !this.musicTimer) {
      this.startMusicLoop();
    }
  }

  public stopAnnouncer(): void {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore environments without speech synthesis
    }
  }

  public announce(id: RadioCalloutId): void {
    if (!this.voiceEnabled) return;
    const entry = RADIO_CALLOUTS[id];
    const nowMs = performance.now();
    if (entry.priority !== 'high' && nowMs - this.lastVoiceTime < 1150) {
      return;
    }
    this.lastVoiceTime = nowMs;

    // Subtle cockpit radio comm-chirp (always crisp even when OS has no TTS voices)
    if (this.sfxEnabled && this.ctx && this.ctx.state === 'running') {
      const t = this.ctx.currentTime;
      if (this.isRetro()) {
        this.synthTone(1174.66, 'square', 0.032, 0.022, t, 1174.66, 2600);
        this.synthTone(1567.98, 'square', 0.04, 0.022, t + 0.038, 1567.98, 2600);
      } else {
        this.synthTone(1320, 'sine', 0.035, 0.024, t, 1760);
        this.playNoiseBurst(0.03, 0.015, 2400);
      }
    }

    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
        return;
      }
      const synth = window.speechSynthesis;
      if (entry.priority === 'high' || synth.speaking) {
        synth.cancel();
      }
      const utter = new SpeechSynthesisUtterance(entry.text);
      utter.lang = 'en-US';
      utter.rate = this.isRetro() ? 1.18 : 1.12;
      utter.pitch = this.isRetro() ? 0.9 : 0.96;
      utter.volume = 0.72;
      const voices = synth.getVoices();
      const preferred =
        voices.find((v) => /en[-_]?US/i.test(v.lang) && /google|natural|samantha|alex|daniel/i.test(v.name)) ??
        voices.find((v) => /^en/i.test(v.lang));
      if (preferred) utter.voice = preferred;
      synth.speak(utter);
    } catch {
      // safely ignore speech synthesis errors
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

  private isRetro(): boolean {
    return this.visualStyle === 'pixel';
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
    const stepMs = 150;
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

    if (this.isRetro()) {
      this.playRetroMusicStep(step, now);
      return;
    }

    if (this.musicMode === 'hangar') {
      // Calm deep orbital arpeggio (3D Sci-Fi)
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
      this.synthTone(110, 'sine', 0.11, 0.05, now, 36);
    }
    if (this.musicMode === 'boss' && (step === 2 || step === 6 || step === 10 || step === 14)) {
      const lead = [329.63, 392.0, 440.0, 493.88][Math.floor(step / 4) % 4];
      this.synthTone(lead, 'square', 0.09, 0.014, now, lead, 1200);
    }
  }

  private playRetroMusicStep(step: number, now: number): void {
    if (this.musicMode === 'hangar') {
      // 16-bit Saturn/Genesis briefing deck arpeggio
      const arp = [220, 261.63, 329.63, 392.0, 329.63, 261.63, 196.0, 246.94];
      if (step % 2 === 0) {
        const freq = arp[(step / 2) % arp.length];
        this.synthTone(freq, 'square', 0.11, 0.018, now, freq, 1800);
      }
      if (step % 4 === 0) {
        const bass = [110, 110, 98.0, 82.41][Math.floor(step / 4) % 4];
        this.synthTone(bass, 'triangle', 0.24, 0.04, now);
      }
      return;
    }

    // Energetic 16-bit vertical shmup chiptune (FM bass + square lead + crisp snare)
    const combatBass = [130.81, 130.81, 155.56, 130.81, 174.61, 174.61, 196.0, 155.56];
    const bossBass = [110.0, 110.0, 123.47, 110.0, 146.83, 130.81, 123.47, 116.54];
    const bassSeq = this.musicMode === 'boss' ? bossBass : combatBass;
    const rawBass = bassSeq[Math.floor(step / 2) % bassSeq.length];
    const bassNote = step % 2 === 0 ? rawBass * 0.5 : rawBass;

    this.synthTone(bassNote, 'triangle', 0.11, 0.042, now);
    this.synthTone(rawBass, 'square', 0.08, 0.016, now, rawBass, 900);

    // Classic arcade lead riff
    const combatLead = [523.25, 0, 622.25, 587.33, 523.25, 0, 466.16, 523.25, 698.46, 0, 622.25, 587.33, 523.25, 587.33, 622.25, 0];
    const bossLead = [440.0, 493.88, 523.25, 493.88, 587.33, 523.25, 493.88, 440.0, 659.25, 587.33, 523.25, 493.88, 466.16, 440.0, 415.3, 440.0];
    const leadFreq = (this.musicMode === 'boss' ? bossLead : combatLead)[step];
    if (leadFreq > 0) {
      this.synthTone(leadFreq, 'square', 0.095, 0.017, now, leadFreq, 2400);
    }

    // Chiptune percussion: punchy triangle kick + crisp white-noise snare/hat
    if (step % 4 === 0) {
      this.synthTone(145, 'triangle', 0.08, 0.055, now, 42);
    } else if (step % 4 === 2) {
      this.playNoiseBurst(0.055, 0.032, 3400);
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
    gain.gain.linearRampToValueAtTime(gainVal, startTime + 0.008);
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
    if (this.isRetro()) {
      const pitch = (overdrive ? 1280 : 980) + (Math.random() - 0.5) * 110;
      this.synthTone(pitch, 'square', 0.055, 0.034, now, 280, 3200);
      return;
    }
    const pitch = (overdrive ? 960 : 760) + (Math.random() - 0.5) * 90;
    this.synthTone(pitch, 'triangle', 0.065, 0.055, now, 220, 2600);
  }

  public playMissile(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.isRetro()) {
      this.synthTone(560, 'square', 0.12, 0.032, now, 210, 1800);
      this.playNoiseBurst(0.08, 0.035, 1900);
      return;
    }
    this.synthTone(420, 'sawtooth', 0.16, 0.04, now, 180, 1200);
  }

  public playEnemyHit(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastHitTime < 0.038) return;
    this.lastHitTime = now;
    if (this.isRetro()) {
      this.synthTone(360 + Math.random() * 100, 'square', 0.032, 0.028, now, 130, 1900);
      this.synthTone(145, 'triangle', 0.036, 0.038, now, 62);
      return;
    }
    this.synthTone(290 + Math.random() * 80, 'square', 0.032, 0.024, now, 115, 1100);
    this.synthTone(155, 'sine', 0.04, 0.045, now, 64);
  }

  public playGraze(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastGrazeTime < 0.85) {
      this.grazeStreak = Math.min(10, this.grazeStreak + 1);
    } else {
      this.grazeStreak = 0;
    }
    this.lastGrazeTime = now;
    const base = 1040 + this.grazeStreak * 95;
    if (this.isRetro()) {
      this.synthTone(base, 'square', 0.045, 0.034, now, base * 1.45, 3800);
      return;
    }
    this.synthTone(base, 'triangle', 0.055, 0.05, now, base * 1.55);
    this.synthTone(base * 1.5, 'sine', 0.04, 0.028, now + 0.01, base * 2.1);
  }

  public playTeslaZap(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.isRetro()) {
      this.synthTone(1480, 'square', 0.045, 0.032, now, 620, 3800);
      this.synthTone(1920, 'square', 0.04, 0.025, now + 0.035, 880, 4000);
      return;
    }
    this.synthTone(1240, 'sawtooth', 0.075, 0.038, now, 420, 3200);
    this.playNoiseBurst(0.05, 0.03, 3800);
  }

  public playRailgun(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.isRetro()) {
      this.synthTone(1650, 'square', 0.14, 0.055, now, 180, 3400);
      this.playNoiseBurst(0.09, 0.06, 2600);
      return;
    }
    this.synthTone(1400, 'sawtooth', 0.16, 0.07, now, 140, 2600);
    this.synthTone(220, 'sine', 0.18, 0.09, now, 45);
    this.playNoiseBurst(0.08, 0.06, 2200);
  }

  public playDash(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.isRetro()) {
      this.synthTone(280, 'square', 0.16, 0.055, now, 1120, 2800);
      this.playNoiseBurst(0.14, 0.055, 2200);
      return;
    }
    this.synthTone(220, 'triangle', 0.2, 0.08, now, 980);
    this.playNoiseBurst(0.18, 0.07, 1800);
  }

  public playPlayerHit(shielded = false): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (shielded) {
      this.synthTone(520, this.isRetro() ? 'square' : 'sine', 0.12, 0.055, now, 920);
    } else if (this.isRetro()) {
      this.synthTone(220, 'square', 0.18, 0.08, now, 55, 1100);
      this.playNoiseBurst(0.14, 0.095, 1200);
    } else {
      this.synthTone(165, 'sawtooth', 0.22, 0.12, now, 42, 600);
      this.playNoiseBurst(0.16, 0.11, 500);
    }
  }

  public playExplosion(size: 'small' | 'medium' | 'boss' = 'small'): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dur = size === 'boss' ? 0.92 : size === 'medium' ? 0.4 : 0.22;
    const vol = size === 'boss' ? 0.24 : size === 'medium' ? 0.16 : 0.1;
    if (this.isRetro()) {
      const cutoff = size === 'boss' ? 1200 : size === 'medium' ? 1800 : 2400;
      // Crisp initial arcade crack + crunchy filtered noise + sub pitch drop
      this.playNoiseBurst(0.045, vol * 0.95, 4200);
      this.playNoiseBurst(dur, vol * 0.92, cutoff);
      this.synthTone(size === 'boss' ? 155 : 210, 'square', dur * 0.72, vol * 0.58, now, 32, 950);
      this.synthTone(size === 'boss' ? 110 : 140, 'triangle', dur * 0.55, vol * 0.65, now, 30);
      return;
    }
    const cutoff = size === 'boss' ? 580 : size === 'medium' ? 840 : 1250;
    // Layered sci-fi punch: sharp transient crack + sub-bass drop + warm debris rumble
    this.playNoiseBurst(0.04, vol * 0.95, 3400);
    this.playNoiseBurst(dur, vol, cutoff);
    this.synthTone(size === 'boss' ? 105 : 145, 'sine', dur * 0.85, vol * 1.05, now, 24);
    this.synthTone(size === 'boss' ? 185 : 230, 'triangle', dur * 0.28, vol * 0.42, now, 48, 700);
  }

  public playChainBlast(chainDepth = 0): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const d = Math.min(5, Math.max(0, chainDepth));
    const pitchBoost = 1 + d * 0.14;
    const vol = Math.min(0.28, 0.19 + d * 0.018);
    if (this.isRetro()) {
      this.playNoiseBurst(0.05, vol, 4400);
      this.playNoiseBurst(0.46, vol * 0.95, 1650 * pitchBoost);
      this.synthTone(240 * pitchBoost, 'square', 0.34, vol * 0.55, now, 34, 1050);
      this.synthTone(160 * pitchBoost, 'triangle', 0.42, vol * 0.65, now, 28);
      return;
    }
    this.playNoiseBurst(0.05, vol, 3600);
    this.playNoiseBurst(0.5, vol, 760 * pitchBoost);
    this.synthTone(165 * pitchBoost, 'sine', 0.48, vol * 1.05, now, 22);
    this.synthTone(320 * pitchBoost, 'triangle', 0.16, vol * 0.42, now, 62, 1100);
  }

  public playCrateBreak(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.isRetro()) {
      this.playNoiseBurst(0.08, 0.075, 2200);
      this.synthTone(784, 'square', 0.06, 0.045, now + 0.02, 784, 3400);
      this.synthTone(1046.5, 'square', 0.085, 0.048, now + 0.075, 1046.5, 3600);
      return;
    }
    this.playNoiseBurst(0.08, 0.07, 1800);
    this.synthTone(659.25, 'triangle', 0.07, 0.055, now + 0.015, 880);
    this.synthTone(1174.66, 'sine', 0.12, 0.055, now + 0.065, 1318.5);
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
    if (this.isRetro()) {
      this.synthTone(freq, 'square', 0.055, 0.04, now, freq, 3600);
      this.synthTone(freq * 1.5, 'square', 0.075, 0.036, now + 0.04, freq * 1.5, 3600);
      return;
    }
    this.synthTone(freq, 'sine', 0.11, 0.065, now, freq * 1.15);
  }

  public playRescueComplete(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    const wave: OscillatorType = this.isRetro() ? 'square' : 'triangle';
    const gain = this.isRetro() ? 0.042 : 0.075;
    chord.forEach((f, idx) => {
      this.synthTone(f, wave, 0.2, gain, now + idx * 0.05, f * 1.01, this.isRetro() ? 2800 : undefined);
    });
  }

  public playPowerupPickup(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.isRetro()) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.synthTone(f, 'square', 0.08, 0.042, now + i * 0.045, f, 3200);
      });
      return;
    }
    this.synthTone(440, 'triangle', 0.12, 0.08, now, 660);
    this.synthTone(660, 'triangle', 0.18, 0.08, now + 0.08, 990);
  }

  public playShieldActivate(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.isRetro()) {
      this.synthTone(330, 'square', 0.28, 0.048, now, 880, 2600);
      this.synthTone(495, 'triangle', 0.26, 0.06, now + 0.04, 990);
      return;
    }
    this.synthTone(280, 'sine', 0.35, 0.1, now, 680);
    this.synthTone(420, 'triangle', 0.3, 0.06, now + 0.04, 880);
  }

  public playLaserActivate(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.isRetro()) {
      this.synthTone(260, 'square', 0.42, 0.055, now, 1180, 3200);
      this.synthTone(780, 'square', 0.4, 0.036, now + 0.04, 520, 2800);
      return;
    }
    this.synthTone(220, 'sawtooth', 0.45, 0.085, now, 880, 2200);
    this.synthTone(660, 'sine', 0.5, 0.06, now + 0.05, 520);
  }

  public playMegaBomb(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.isRetro()) {
      this.synthTone(220, 'square', 0.72, 0.11, now, 32, 1400);
      this.playNoiseBurst(0.75, 0.17, 1800);
      this.synthTone(660, 'square', 0.25, 0.05, now, 110, 2200);
      return;
    }
    this.synthTone(160, 'sine', 0.85, 0.2, now, 26);
    this.playNoiseBurst(0.75, 0.18, 900);
    this.synthTone(480, 'triangle', 0.35, 0.07, now, 110);
  }

  public playBossWarning(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.isRetro()) {
      // Classic 16-bit arcade dual-tone warning klaxon
      for (let i = 0; i < 4; i++) {
        const t = now + i * 0.28;
        this.synthTone(520, 'square', 0.12, 0.055, t, 390, 2200);
        this.synthTone(390, 'square', 0.12, 0.05, t + 0.12, 260, 1800);
      }
      return;
    }
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.38;
      this.synthTone(340, 'sawtooth', 0.24, 0.085, t, 210, 950);
    }
  }

  public playUiClick(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.isRetro()) {
      this.synthTone(880, 'square', 0.04, 0.032, now, 1175, 3200);
      return;
    }
    this.synthTone(620, 'triangle', 0.05, 0.05, now, 820);
  }

  public playUpgradeBuy(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.isRetro()) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.synthTone(f, 'square', 0.09, 0.045, now + i * 0.055, f, 3200);
      });
      return;
    }
    this.synthTone(440, 'triangle', 0.1, 0.075, now, 554.37);
    this.synthTone(554.37, 'triangle', 0.12, 0.075, now + 0.07, 659.25);
    this.synthTone(659.25, 'sine', 0.22, 0.08, now + 0.14, 880);
  }

  public playVictory(): void {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    const wave: OscillatorType = this.isRetro() ? 'square' : 'triangle';
    const gain = this.isRetro() ? 0.048 : 0.08;
    notes.forEach((f, idx) => {
      this.synthTone(f, wave, 0.3, gain, now + idx * 0.085, f, this.isRetro() ? 3200 : undefined);
    });
  }
}
