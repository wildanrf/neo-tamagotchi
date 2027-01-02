// Musik latar dan efek suara, semuanya disintesis Web Audio (tanpa file audio).
// Melodi ditulis per not 1/8: nama not, "." = tahan, "-" = diam. Satu string = satu birama.
const TRACKS = {
  day: {
    bpm: 108, lead: "flute", drums: "soft", gain: 0.9,
    chords: "C Am F G C Am Dm G F G Em Am F G C C",
    melody: [
      "E5 . G5 . C6 . B5 G5", "A5 . . G5 E5 . . -", "F5 . A5 . C6 . A5 F5", "G5 . . . D5 . G5 -",
      "E5 . G5 . C6 . D6 C6", "A5 . C6 . A5 G5 E5 .", "F5 . E5 . D5 . F5 .", "G5 . . . . . - -",
      "A5 . A5 G5 A5 . C6 .", "B5 . B5 A5 B5 . D6 .", "G5 . E5 . G5 . B5 .", "C6 . . B5 A5 . . -",
      "A5 . C6 . A5 . F5 .", "G5 . A5 B5 D6 . B5 .", "C6 . . . G5 . E5 .", "C5 . . . - - - -",
    ],
  },
  night: {
    bpm: 72, lead: "bell", drums: null, gain: 0.75,
    chords: "F C Dm Bb F C C F",
    melody: [
      "A5 . C6 . A5 .", "G5 . . . E5 .", "F5 . A5 . F5 .", "D5 . . . . .",
      "F5 . A5 . C6 .", "Bb5 . A5 . G5 .", "E5 . D5 . E5 .", "F5 . . . . .",
    ],
  },
  catch: {
    bpm: 148, lead: "synth", drums: "drive", gain: 0.8,
    chords: "Am F C G Am F G E",
    melody: [
      "A5 - A5 C6 E6 . C6 A5", "A5 - A5 C6 F6 . C6 A5", "G5 - G5 C6 E6 . C6 G5", "B5 - D6 . B5 . G5 .",
      "E6 . D6 C6 A5 . C6 .", "F6 . E6 C6 A5 . C6 .", "D6 . B5 G5 B5 . D6 .", "E6 - E6 - E6 . . -",
    ],
  },
  // 10 birama = 15 detik, sama dengan durasi Gelembung Raksasa: akor terus menanjak
  bubble: {
    bpm: 160, lead: "pluck", drums: "drive", gain: 0.85,
    chords: "C C F F G G Am Am F G",
    melody: [
      "C5 E5 G5 E5 C5 E5 G5 E5", "C5 E5 G5 C6 G5 E5 G5 C6", "F5 A5 C6 A5 F5 A5 C6 A5", "F5 A5 C6 F6 C6 A5 C6 F6",
      "G5 B5 D6 B5 G5 B5 D6 B5", "G5 B5 D6 G6 D6 B5 D6 G6", "A5 C6 E6 C6 A5 C6 E6 C6", "A5 C6 E6 A6 E6 C6 E6 A6",
      "A5 C6 F6 C6 A5 C6 F6 A6", "B5 D6 G6 D6 B5 D6 G6 B6",
    ],
  },
  // Musik santai untuk mode Jalan-Jalan ke Taman (nada natural C mayor agar kompatibel dengan toMidi)
  walk: {
    bpm: 116, lead: "flute", drums: "soft", gain: 0.85,
    chords: "C G Am F C G F C",
    melody: [
      "E5 . G5 . C6 . D6 E6", "D6 . . B5 G5 . . -", "C6 . B5 A5 E5 . A5 .", "F5 . A5 . C6 . B5 A5",
      "G5 . C6 . E6 . D6 C6", "D6 . B5 G5 B5 . D6 .", "F5 . A5 . C6 . A5 G5", "C6 . . . - - - -",
    ],
  },
};

// Tiap tema kamar memberi warna sendiri pada musik siang
const THEME_SOUND = {
  ocean: { lead: "bell", bpm: 92, shift: -2 },
  sakura: { lead: "pluck", bpm: 100, shift: 2 },
  space: { lead: "synth", bpm: 94, shift: -5 },
};

const NOTE_INDEX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const toMidi = (name) => {
  const [, letter, flat, octave] = /^([A-G])(b?)(\d)$/.exec(name);
  return NOTE_INDEX[letter] - (flat ? 1 : 0) + (Number(octave) + 1) * 12;
};
const toHz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const chordNotes = (name) => {
  const root = toMidi(name.replace("m", "") + "3");
  return [root, root + (name.endsWith("m") ? 3 : 4), root + 7];
};

class GameAudio {
  constructor(ctx) {
    this.ctx = ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 8;
    limiter.connect(ctx.destination);

    this.music = this.bus(1.4, limiter);
    this.sfx = this.bus(1.6, limiter);
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 9000;
    this.filter.connect(this.music);

    // Gema pendek supaya ruangannya terasa
    this.echo = ctx.createDelay(1);
    this.echo.delayTime.value = 0.27;
    const feedback = this.bus(0.28, this.echo);
    const damp = ctx.createBiquadFilter();
    damp.type = "lowpass";
    damp.frequency.value = 2600;
    this.echo.connect(damp);
    damp.connect(feedback);
    damp.connect(this.bus(0.5, this.filter));

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.current = null;
  }

  bus(gain, dest) {
    const g = this.ctx.createGain();
    g.gain.value = gain;
    g.connect(dest);
    return g;
  }

  // Satu suara dengan amplop halus (tanpa bunyi "klik")
  tone({ freq, to, t, dur, type = "sine", gain = 0.1, attack = 0.008, dest, detune = 0 }) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.02));
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + Math.max(dur, attack + 0.02) + 0.02);
  }

  hiss({ t, dur, gain, type = "highpass", freq = 7000, dest }) {
    const src = this.ctx.createBufferSource();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    src.buffer = this.noise;
    f.type = type;
    f.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 0.5, dur + 0.02);
  }

  lead(kind, midi, t, dur, dest) {
    const freq = toHz(midi);
    if (kind === "bell") {
      this.tone({ freq, t, dur: dur + 1.1, gain: 0.16, attack: 0.004, dest });
      this.tone({ freq: freq * 3, t, dur: 0.4, gain: 0.03, attack: 0.003, dest });
    } else if (kind === "pluck") {
      this.tone({ freq, t, dur: Math.min(dur + 0.2, 0.5), type: "triangle", gain: 0.2, attack: 0.004, dest });
      this.tone({ freq: freq * 2, t, dur: 0.12, gain: 0.05, attack: 0.003, dest });
    } else if (kind === "synth") {
      this.tone({ freq, t, dur: dur + 0.08, type: "square", gain: 0.045, attack: 0.01, detune: -6, dest });
      this.tone({ freq, t, dur: dur + 0.08, type: "sawtooth", gain: 0.035, attack: 0.01, detune: 6, dest });
    } else {
      this.tone({ freq, t, dur: dur + 0.18, type: "triangle", gain: 0.17, attack: 0.03, dest });
      this.tone({ freq: freq * 2, t, dur: dur + 0.05, gain: 0.03, attack: 0.04, dest });
    }
  }

  drum(kind, step, perBar, t, dest) {
    const kick = kind === "drive" ? step % 2 === 0 : step === 0 || step === 5;
    if (kick) this.tone({ freq: 130, to: 45, t, dur: 0.16, gain: kind === "drive" ? 0.3 : 0.2, attack: 0.003, dest });
    if (step % 4 === 2) this.hiss({ t, dur: 0.12, gain: kind === "drive" ? 0.12 : 0.05, type: "bandpass", freq: 1900, dest });
    if (kind === "drive" || step % 2 === 1) this.hiss({ t, dur: 0.04, gain: step % 2 ? 0.045 : 0.025, dest });
  }

  play(name, themeId = "sunny") {
    const key = name === "day" ? `day:${themeId}` : name;
    if (this.current?.key === key) return;
    this.stop();
    const track = { ...TRACKS[name], ...(name === "day" ? THEME_SOUND[themeId] : {}) };
    const now = this.ctx.currentTime;
    const out = this.bus(0.0001, this.filter);
    out.gain.exponentialRampToValueAtTime(track.gain, now + 0.4);
    const send = this.ctx.createGain();
    send.gain.value = 0.3;
    out.connect(send);
    send.connect(this.echo);
    this.current = {
      key, track, out, step: 0, next: now + 0.08,
      bars: track.melody.map((b) => b.split(" ")),
      chords: track.chords.split(" ").map(chordNotes),
    };
  }

  stop() {
    if (!this.current) return;
    const { out } = this.current;
    const now = this.ctx.currentTime;
    out.gain.cancelScheduledValues(now);
    out.gain.setTargetAtTime(0.0001, now, 0.12);
    setTimeout(() => out.disconnect(), 1500);
    this.current = null;
  }

  // Menjadwalkan not sampai waktu tertentu; dipanggil berkala agar tempo tidak terganggu animasi
  scheduleUntil(until) {
    const c = this.current;
    if (!c) return;
    const eighth = 30 / c.track.bpm;
    if (c.next < this.ctx.currentTime) c.next = this.ctx.currentTime + 0.05; // setelah tab tertidur
    while (c.next < until) {
      const perBar = c.bars[0].length;
      const barNo = Math.floor(c.step / perBar);
      const bar = barNo % c.bars.length;
      const pos = c.step % perBar;
      const t = c.next;
      const shift = c.track.shift || 0;
      const row = c.bars[bar];
      const chord = c.chords[bar];

      if (row[pos] !== "." && row[pos] !== "-") {
        let len = 1;
        while (row[pos + len] === ".") len++;
        this.lead(c.track.lead, toMidi(row[pos]) + shift, t, len * eighth, c.out);
      }
      // Bas di ketukan utama, arpeggio mengisi sisanya
      if (pos === 0 || (perBar === 8 && pos === 4)) {
        const root = chord[pos === 4 ? 2 : 0] - 12 + shift;
        this.tone({ freq: toHz(root), t, dur: eighth * 3.2, type: "triangle", gain: 0.24, attack: 0.012, dest: c.out });
      }
      const arp = [0, 1, 2, 1][pos % 4];
      this.tone({ freq: toHz(chord[arp] + 12 + shift), t, dur: eighth * 1.4, type: "triangle", gain: 0.05, attack: 0.006, dest: c.out });
      // Putaran kedua diberi harmoni agar tidak terasa berulang
      if (pos === 0 && Math.floor(barNo / c.bars.length) % 2 === 1) {
        chord.forEach((n) => this.tone({ freq: toHz(n + 12 + shift), t, dur: eighth * perBar, gain: 0.035, attack: 0.15, dest: c.out }));
      }
      if (c.track.drums) this.drum(c.track.drums, pos, perBar, t, c.out);

      c.next += eighth;
      c.step++;
    }
  }

  // 0 = teredam (Chippy di dalam rumah), 1 = terbuka penuh
  setBrightness(v) {
    this.filter.frequency.setTargetAtTime(500 * 18 ** Math.max(0, Math.min(1, v)), this.ctx.currentTime, 0.2);
  }

  setMusicVolume(v) {
    const level = Math.max(0, Math.min(1, Number(v) || 0));
    this.music.gain.setTargetAtTime(level * 1.4, this.ctx.currentTime, 0.04);
  }

  setSfxVolume(v) {
    const level = Math.max(0, Math.min(1, Number(v) || 0));
    this.sfx.gain.setTargetAtTime(level * 1.6, this.ctx.currentTime, 0.04);
  }

  effect(name, { level = 0 } = {}) {
    const t = this.ctx.currentTime + 0.005;
    const dest = this.sfx;
    if (name === "pump") {
      const f = 240 + level * 5;
      this.tone({ freq: f, to: f * 1.9, t, dur: 0.11, gain: 0.16, dest });
      this.hiss({ t, dur: 0.05, gain: 0.03, type: "bandpass", freq: 1500 + level * 20, dest });
    } else if (name === "pop") {
      this.hiss({ t, dur: 0.22, gain: 0.35, type: "bandpass", freq: 1200, dest });
      this.tone({ freq: 700, to: 90, t, dur: 0.18, gain: 0.25, dest });
      [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone({ freq: f, t: t + 0.1 + i * 0.075, dur: 0.4, type: "triangle", gain: 0.13, dest }));
    } else if (name === "munch") {
      [0, 0.11, 0.22].forEach((d) => {
        this.hiss({ t: t + d, dur: 0.06, gain: 0.16, type: "bandpass", freq: 900, dest });
        this.tone({ freq: 260, to: 150, t: t + d, dur: 0.07, type: "triangle", gain: 0.1, dest });
      });
    } else if (name === "boing") {
      this.tone({ freq: 170, to: 520, t, dur: 0.2, type: "triangle", gain: 0.17, dest });
    } else if (name === "dash") {
      this.hiss({ t, dur: 0.2, gain: 0.13, type: "bandpass", freq: 2600, dest });
      this.tone({ freq: 380, to: 1100, t, dur: 0.15, type: "triangle", gain: 0.08, dest });
    } else if (name === "splat") {
      this.tone({ freq: 230, to: 60, t, dur: 0.25, type: "sawtooth", gain: 0.1, dest });
      this.hiss({ t, dur: 0.14, gain: 0.14, type: "lowpass", freq: 700, dest });
    } else if (name === "purr") {
      this.tone({ freq: 390, to: 540, t, dur: 0.11, type: "triangle", gain: 0.11, dest });
      this.tone({ freq: 520, to: 690, t: t + 0.08, dur: 0.12, type: "sine", gain: 0.09, dest });
    } else if (name === "giggle") {
      const notes = [[520, 690], [600, 820], [560, 780], [680, 990]];
      notes.forEach(([f1, f2], i) => {
        const at = t + i * 0.068;
        this.tone({ freq: f1, to: f2, t: at, dur: 0.075, type: "triangle", gain: 0.13, attack: 0.006, dest });
        this.tone({ freq: f2 * 1.5, t: at + 0.01, dur: 0.06, type: "sine", gain: 0.035, attack: 0.005, dest });
      });
    } else if (name === "spicy") {
      this.hiss({ t, dur: 0.24, gain: 0.18, type: "bandpass", freq: 2200, dest });
      [[440, 760], [520, 900], [620, 1080]].forEach(([f1, f2], i) => {
        this.tone({ freq: f1, to: f2, t: t + 0.06 + i * 0.09, dur: 0.09, type: "triangle", gain: 0.14, attack: 0.005, dest });
      });
    } else if (name === "sour") {
      [[540, 320], [340, 640], [620, 360], [390, 520]].forEach(([f1, f2], i) => {
        this.tone({ freq: f1, to: f2, t: t + i * 0.075, dur: 0.08, type: "triangle", gain: 0.13, attack: 0.005, dest });
      });
    } else if (name === "cold") {
      this.hiss({ t, dur: 0.2, gain: 0.08, type: "highpass", freq: 4500, dest });
      [880, 988, 840, 1046, 932, 1108].forEach((f, i) => {
        this.tone({ freq: f, t: t + i * 0.055, dur: 0.055, type: "sine", gain: 0.11, attack: 0.004, dest });
      });
    } else if (name === "splash") {
      this.hiss({ t, dur: 0.22, gain: 0.14, type: "bandpass", freq: 1400, dest });
      [[380, 640], [480, 780], [600, 980]].forEach(([f1, f2], i) => {
        this.tone({ freq: f1, to: f2, t: t + 0.04 + i * 0.07, dur: 0.08, type: "sine", gain: 0.11, attack: 0.005, dest });
      });
    } else if (name === "quack") {
      [[560, 390], [620, 420]].forEach(([f1, f2], i) => {
        const at = t + i * 0.13;
        this.tone({ freq: f1, to: f2, t: at, dur: 0.11, type: "sawtooth", gain: 0.07, attack: 0.006, dest });
        this.tone({ freq: f1 * 1.5, to: f2 * 1.4, t: at, dur: 0.1, type: "triangle", gain: 0.09, attack: 0.006, dest });
      });
    } else if (name === "click") {
      this.tone({ freq: 1350, to: 850, t, dur: 0.045, type: "triangle", gain: 0.12, attack: 0.002, dest });
    } else if (name === "chirp") {
      [[1050, 1680], [1220, 1920]].forEach(([f1, f2], i) => {
        this.tone({ freq: f1, to: f2, t: t + i * 0.11, dur: 0.09, type: "sine", gain: 0.09, attack: 0.005, dest });
      });
    } else if (name === "twinkle") {
      [659, 784, 1046, 1318].forEach((f, i) => {
        this.tone({ freq: f, t: t + i * 0.075, dur: 0.34, type: "sine", gain: 0.11, attack: 0.004, dest });
      });
    }
  }

  beep(freq, dur = 0.08, type = "sine", gain = 0.06) {
    const t = this.ctx.currentTime + 0.003;
    this.tone({ freq, t, dur: dur + 0.12, type: type === "sawtooth" ? "triangle" : type, gain: gain * 1.7, dest: this.sfx });
    this.tone({ freq: freq * 2, t, dur: dur + 0.04, gain: gain * 0.4, dest: this.sfx });
  }
}
