class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private ambientGain: GainNode | null = null;
  private ambientOsc1: OscillatorNode | null = null;
  private ambientOsc2: OscillatorNode | null = null;
  private ambientRunning = false;

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(m ? 0 : 0.025, this.ctx.currentTime, 0.15);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.startAmbient();
  }

  private startAmbient() {
    if (this.ambientRunning || !this.ctx) return;
    this.ambientRunning = true;
    try {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;

      const gain = this.ctx.createGain();
      gain.gain.value = this.muted ? 0 : 0.025;

      const osc1 = this.ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = 55;

      const osc2 = this.ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 82.4;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      osc1.start();
      osc2.start();

      this.ambientGain = gain;
      this.ambientOsc1 = osc1;
      this.ambientOsc2 = osc2;
    } catch {
      // Ignore Web Audio restrictions
    }
  }

  setAmbientFloor(floorId: number) {
    if (!this.ambientOsc1 || !this.ambientOsc2 || !this.ctx) return;
    const base = floorId === 1 ? 55 : floorId === 2 ? 49 : floorId === 3 ? 44 : 38;
    this.ambientOsc1.frequency.setTargetAtTime(base, this.ctx.currentTime, 0.5);
    this.ambientOsc2.frequency.setTargetAtTime(base * 1.498, this.ctx.currentTime, 0.5);
  }

  ambientDrip() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const freq = 640 + Math.random() * 480;
    this.tone('sine', freq, freq * 1.35, 0.14, 0.018);
  }

  private tone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    gainVal: number,
    delay = 0,
  ) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noise(duration: number, filterFreq: number, gainVal: number, delay = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.2;

    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime + delay;
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  swing(combo: number) {
    this.noise(combo === 2 ? 0.16 : 0.11, combo === 2 ? 420 : 680, combo === 2 ? 0.16 : 0.1);
    this.tone('triangle', combo === 2 ? 260 : 340, 110, combo === 2 ? 0.15 : 0.1, 0.08);
  }

  hit(crit: boolean) {
    this.tone('square', crit ? 190 : 140, 55, crit ? 0.12 : 0.08, crit ? 0.11 : 0.07);
    if (crit) this.tone('sawtooth', 520, 240, 0.09, 0.05, 0.01);
  }

  bow() {
    this.tone('triangle', 480, 190, 0.09, 0.09);
    this.noise(0.05, 1600, 0.06);
  }

  dodge() {
    this.noise(0.14, 900, 0.08);
    this.tone('sine', 220, 120, 0.12, 0.05);
  }

  emerald() {
    this.tone('sine', 780, 1180, 0.11, 0.07);
    this.tone('sine', 1040, 1520, 0.14, 0.05, 0.05);
  }

  keyPickup() {
    this.tone('triangle', 660, 880, 0.14, 0.09, 0);
    this.tone('triangle', 880, 1320, 0.22, 0.1, 0.08);
    this.tone('sine', 1320, 1760, 0.28, 0.08, 0.16);
  }

  potion() {
    this.tone('sine', 340, 580, 0.12, 0.08);
    this.tone('triangle', 520, 760, 0.16, 0.07, 0.08);
  }

  crate() {
    this.noise(0.14, 520, 0.14);
    this.tone('square', 130, 50, 0.1, 0.07);
  }

  secretBreak() {
    this.noise(0.45, 220, 0.24);
    this.tone('sawtooth', 120, 42, 0.42, 0.14);
    this.tone('triangle', 520, 780, 0.26, 0.08, 0.18);
  }

  gateOpen() {
    this.noise(0.38, 300, 0.18);
    this.tone('sawtooth', 110, 70, 0.35, 0.12);
    this.tone('triangle', 550, 820, 0.25, 0.08, 0.22);
  }

  checkpoint() {
    this.tone('sine', 392, 392, 0.35, 0.09, 0);
    this.tone('sine', 587.3, 587.3, 0.42, 0.09, 0.1);
    this.tone('triangle', 784, 784, 0.55, 0.08, 0.2);
  }

  levelUp() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, i) => {
      this.tone('triangle', n, n, i === notes.length - 1 ? 0.5 : 0.16, 0.1, i * 0.08);
    });
  }

  trapClick() {
    this.tone('square', 900, 420, 0.05, 0.055);
  }

  trapSnap() {
    this.noise(0.12, 1900, 0.16);
    this.tone('sawtooth', 260, 90, 0.12, 0.11);
  }

  spiderHiss() {
    this.noise(0.16, 3200, 0.06);
    this.tone('triangle', 680, 420, 0.09, 0.04);
  }

  guardianBolt() {
    this.tone('sine', 820, 320, 0.14, 0.07);
    this.tone('triangle', 420, 260, 0.1, 0.05, 0.03);
  }

  chest() {
    this.tone('triangle', 440, 440, 0.14, 0.09, 0);
    this.tone('triangle', 554, 554, 0.14, 0.09, 0.08);
    this.tone('triangle', 659, 659, 0.16, 0.09, 0.16);
    this.tone('triangle', 880, 880, 0.34, 0.11, 0.24);
  }

  creeperHiss() {
    this.noise(0.42, 2600, 0.09);
  }

  boom() {
    this.noise(0.36, 180, 0.24);
    this.tone('sawtooth', 120, 32, 0.34, 0.18);
  }

  lightning() {
    this.noise(0.28, 1200, 0.22);
    this.tone('sawtooth', 620, 60, 0.26, 0.14);
  }

  shield() {
    this.tone('sine', 300, 600, 0.2, 0.08);
    this.tone('triangle', 600, 900, 0.24, 0.06, 0.06);
  }

  hurt() {
    this.tone('sawtooth', 150, 65, 0.14, 0.12);
  }

  portal() {
    this.tone('sine', 260, 520, 0.35, 0.09);
    this.tone('triangle', 390, 780, 0.4, 0.07, 0.08);
  }

  bossSlam() {
    this.noise(0.32, 140, 0.22);
    this.tone('triangle', 95, 28, 0.32, 0.2);
  }

  bossPhase() {
    this.noise(0.55, 160, 0.22);
    this.tone('sawtooth', 110, 55, 0.55, 0.16);
    this.tone('sawtooth', 165, 82, 0.48, 0.1, 0.12);
  }

  victory() {
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.tone('triangle', n, n, i === notes.length - 1 ? 0.55 : 0.18, 0.09, i * 0.1);
    });
  }

  click() {
    this.tone('triangle', 520, 380, 0.05, 0.045);
  }
}

export const sound = new SoundEngine();
