(function () {
  window.RTS = window.RTS || {};

  let ctx = null;

  function unlock() {
    if (!ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function envGain(time, duration, volume, intensity) {
    const gain = ctx.createGain();
    const v = Math.max(0, Math.min(1, volume)) * Math.max(0.05, intensity || 1);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    gain.connect(ctx.destination);
    return gain;
  }

  function tone(freq, duration, type, volume, intensity, startOffset) {
    if (!ctx) return;
    const t = ctx.currentTime + (startOffset || 0);
    const osc = ctx.createOscillator();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t);
    const gain = envGain(t, duration, volume, intensity);
    osc.connect(gain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  function sweep(start, end, duration, type, volume, intensity) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type || "sawtooth";
    osc.frequency.setValueAtTime(start, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + duration);
    const gain = envGain(t, duration, volume, intensity);
    osc.connect(gain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  function playEvent(event, settings) {
    if (!event || event.type === "none" || !settings.soundEnabled) return;
    if (!ctx || ctx.state === "suspended") return;
    const preset = settings.soundPreset || "classic";
    const volume = settings.volume == null ? 0.55 : settings.volume;
    const i = event.intensity || 1;

    if (preset === "scifi") {
      if (event.type === "explosion") sweep(120, 35, 0.34, "sawtooth", volume, i);
      else if (event.type === "laser") sweep(840, 420, 0.12, "square", volume, i * 0.65);
      else if (event.type === "missile") sweep(260, 580, 0.18, "sawtooth", volume, i * 0.45);
      else if (event.type === "warning") { tone(520, 0.12, "square", volume, i); tone(390, 0.12, "square", volume, i, 0.16); }
      else if (event.type === "victory") { tone(520, 0.16, "triangle", volume, i); tone(780, 0.22, "triangle", volume, i, 0.16); }
      else if (event.type === "defeat") sweep(300, 80, 0.55, "sawtooth", volume, i);
      else tone(640, 0.07, "square", volume, i * 0.55);
      return;
    }

    if (preset === "arcade") {
      if (event.type === "explosion") { tone(90, 0.12, "square", volume, i); tone(55, 0.18, "square", volume, i * 0.8, 0.04); }
      else if (event.type === "command" || event.type === "select") tone(880, 0.045, "square", volume, i * 0.45);
      else if (event.type === "train" || event.type === "build") { tone(660, 0.05, "square", volume, i); tone(990, 0.05, "square", volume, i, 0.06); }
      else if (event.type === "warning") { tone(240, 0.09, "square", volume, i); tone(240, 0.09, "square", volume, i, 0.13); }
      else if (event.type === "victory") { tone(660, 0.08, "square", volume, i); tone(880, 0.08, "square", volume, i, 0.09); tone(1320, 0.18, "square", volume, i, 0.18); }
      else if (event.type === "defeat") sweep(220, 70, 0.42, "square", volume, i);
      else tone(720, 0.05, "square", volume, i * 0.42);
      return;
    }

    if (event.type === "explosion") sweep(110, 45, 0.28, "triangle", volume, i);
    else if (event.type === "shell") tone(150, 0.08, "triangle", volume, i * 0.45);
    else if (event.type === "fire") tone(310, 0.045, "square", volume, i * 0.45);
    else if (event.type === "laser") tone(780, 0.055, "sine", volume, i * 0.48);
    else if (event.type === "missile") sweep(190, 330, 0.14, "triangle", volume, i * 0.35);
    else if (event.type === "command" || event.type === "select") tone(520, 0.04, "sine", volume, i * 0.45);
    else if (event.type === "train" || event.type === "build") { tone(440, 0.08, "triangle", volume, i); tone(660, 0.08, "triangle", volume, i, 0.08); }
    else if (event.type === "warning") { tone(220, 0.14, "sawtooth", volume, i); tone(220, 0.14, "sawtooth", volume, i, 0.18); }
    else if (event.type === "victory") { tone(440, 0.16, "triangle", volume, i); tone(660, 0.18, "triangle", volume, i, 0.16); tone(880, 0.25, "triangle", volume, i, 0.32); }
    else if (event.type === "defeat") sweep(260, 65, 0.52, "triangle", volume, i);
    else tone(400, 0.04, "sine", volume, i * 0.35);
  }

  function playQueued(state) {
    if (!state || !state.sounds || state.sounds.length === 0) return;
    const events = state.sounds.splice(0, 8);
    for (const event of events) playEvent(event, state.client);
    state.sounds.length = 0;
  }

  window.RTS.Audio = {
    unlock,
    playQueued
  };
})();
