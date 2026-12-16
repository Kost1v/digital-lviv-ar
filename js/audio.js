/* Аудіосистема «Цифровий Львів · AR» (Лаб. 3 та Лаб. 4):
   1) Snd — атмосферний звук (вечірній вітер, дзвін ратуші, короткі сигнали подій);
   2) AudioGuide — 25-секундний інтерактивний аудіогід із синхронізованими українськими субтитрами,
      прогрес-баром, озвученням Web Speech API (uk-UA) та вступним передзвоном audio_ratusha_chime.wav. */
import { AUDIO_GUIDE_DURATION, AUDIO_GUIDE_SEGMENTS } from './config.js';

export const Snd = (() => {
  let ctx, master, wind, windG, nightG, on = false;
  const init = () => {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);

    // М'який атмосферний вітер на площі Ринок
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let l = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; l = (l + 0.02 * w) / 1.02; d[i] = l * 3.0; }
    wind = ctx.createBufferSource(); wind.buffer = buf; wind.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 360; f.Q.value = 0.8;
    windG = ctx.createGain(); windG.gain.value = 0.35;
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 0.11; lg.gain.value = 0.18;
    lfo.connect(lg); lg.connect(windG.gain); lfo.start();
    wind.connect(f); f.connect(windG); windG.connect(master); wind.start();

    // Теплий нічний обертон
    const pad = ctx.createOscillator(); pad.type = 'sine'; pad.frequency.value = 164.81;
    nightG = ctx.createGain(); nightG.gain.value = 0;
    pad.connect(nightG); nightG.connect(master); pad.start();
  };

  const bellTone = (f, t0, dur, vol) => {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    o2.type = 'triangle'; o2.frequency.value = f * 2;
    const g2 = ctx.createGain(); g2.gain.value = 0.18;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(master);
    o.start(t0); o2.start(t0); o.stop(t0 + dur + 0.05); o2.stop(t0 + dur + 0.05);
  };

  return {
    get on() { return on; },
    suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); },
    resume() { if (ctx && on && ctx.state !== 'running') ctx.resume(); },
    toggle() {
      init();
      if (!ctx) return false;
      on = !on;
      if (ctx.state !== 'running') ctx.resume();
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.linearRampToValueAtTime(on ? 0.5 : 0, ctx.currentTime + 0.35);
      if (on) this.chime(0);
      return on;
    },
    chime(kind = 1) {
      if (!on || !ctx) return;
      const t = ctx.currentTime + 0.02;
      // Мотив дзвонів Львівської ратуші
      const seq = kind === 2 ? [329.63, 415.30, 493.88, 659.25] : kind === 1 ? [493.88, 659.25] : [659.25];
      seq.forEach((f, i) => bellTone(f, t + i * 0.14, 1.15, 0.09));
    },
    mood(night, snow) {
      if (!ctx) return;
      const t = ctx.currentTime + 0.05;
      nightG.gain.linearRampToValueAtTime(night > 0.5 ? 0.025 : 0, t + 1.2);
      windG.gain.linearRampToValueAtTime(snow > 0.5 ? 0.72 : 0.35, t + 1.2);
    },
  };
})();

// ───────── Інтерактивний аудіогід (Лаб. 3 + Лаб. 4) ─────────
export class AudioGuide {
  constructor(onUpdate) {
    this.onUpdate = onUpdate; // ({ playing, elapsed, duration, text })
    this.duration = AUDIO_GUIDE_DURATION;
    this.elapsed = 0;
    this.playing = false;
    this.timer = 0;
    this.lastTick = 0;
    this.spokenIdx = -1;
    this.chimeAudio = new Audio('assets/audio/audio_ratusha_chime.wav');
    this.chimeAudio.volume = 0.28;
  }

  segmentAt(sec) {
    let idx = 0;
    for (let i = 0; i < AUDIO_GUIDE_SEGMENTS.length; i++) {
      if (sec >= AUDIO_GUIDE_SEGMENTS[i].t) idx = i;
    }
    return idx;
  }

  speak(text) {
    try {
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'uk-UA';
      u.rate = 0.98;
      u.pitch = 1.0;
      const voices = window.speechSynthesis.getVoices();
      const uk = voices.find(v => /^uk/i.test(v.lang));
      if (uk) u.voice = uk;
      window.speechSynthesis.speak(u);
    } catch (_) { /* speech synthesis недоступний */ }
  }

  play() {
    if (this.playing) return;
    if (this.elapsed >= this.duration - 0.1) {
      this.elapsed = 0;
      this.spokenIdx = -1;
    }
    this.playing = true;
    this.lastTick = performance.now();
    if (this.elapsed < 0.5) {
      this.chimeAudio.currentTime = 0;
      this.chimeAudio.play().catch(() => {});
    }
    const idx = this.segmentAt(this.elapsed);
    this.spokenIdx = idx;
    this.speak(AUDIO_GUIDE_SEGMENTS[idx].text);
    this.emit();
    this.timer = setInterval(() => this.tick(), 120);
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this.timer);
    this.chimeAudio.pause();
    try { window.speechSynthesis?.cancel(); } catch (_) {}
    this.emit();
  }

  stop() {
    this.pause();
    this.elapsed = 0;
    this.spokenIdx = -1;
    this.emit();
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
    return this.playing;
  }

  tick() {
    if (!this.playing) return;
    const now = performance.now();
    this.elapsed = Math.min(this.duration, this.elapsed + (now - this.lastTick) / 1000);
    this.lastTick = now;
    const idx = this.segmentAt(this.elapsed);
    if (idx !== this.spokenIdx) {
      this.spokenIdx = idx;
      this.speak(AUDIO_GUIDE_SEGMENTS[idx].text);
    }
    if (this.elapsed >= this.duration) {
      this.pause();
      return;
    }
    this.emit();
  }

  emit() {
    const idx = this.segmentAt(this.elapsed);
    this.onUpdate?.({
      playing: this.playing,
      elapsed: this.elapsed,
      duration: this.duration,
      text: AUDIO_GUIDE_SEGMENTS[idx].text,
    });
  }
}
