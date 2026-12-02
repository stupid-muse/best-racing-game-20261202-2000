// Copper Canyon Circuit — sound, synthesised live with WebAudio: an engine
// hum that follows speed, a skid hiss, countdown beeps. No audio files.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidSource = null;
    this.skidGain = null;
    this.muted = false;
    this.unlocked = false;
  }

  /** Must be called from a user gesture at least once. Safe to call often. */
  unlock() {
    if (this.unlocked) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      this.engineOsc.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();

      // Looping white noise for skids.
      const len = this.ctx.sampleRate;
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      this.skidSource = this.ctx.createBufferSource();
      this.skidSource.buffer = buffer;
      this.skidSource.loop = true;
      const skidFilter = this.ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1400;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      this.skidSource.connect(skidFilter);
      skidFilter.connect(this.skidGain);
      this.skidGain.connect(this.ctx.destination);
      this.skidSource.start();
      this.unlocked = true;
    } catch {
      // Headless or no audio device: the game plays silent.
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) this.ctx.resume().catch(() => {});
    return this.muted;
  }

  /** Per-frame: engine pitch from speed, skid hiss from sliding. */
  update(speed, topSpeed, skid, racing) {
    if (!this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const frac = Math.min(1, speed / topSpeed);
    const targetEngine = racing ? 0.045 + frac * 0.05 : 0;
    this.engineGain.gain.setTargetAtTime(targetEngine, this.ctx.currentTime, 0.08);
    this.engineOsc.frequency.setTargetAtTime(55 + frac * 165, this.ctx.currentTime, 0.08);
    const targetSkid = racing ? Math.max(0, skid - 0.45) * 0.09 : 0;
    this.skidGain.gain.setTargetAtTime(targetSkid, this.ctx.currentTime, 0.05);
  }

  beep(freq = 660, ms = 120) {
    if (!this.ctx || this.muted) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + ms / 1000);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + ms / 1000);
    } catch { /* silent */ }
  }
}
