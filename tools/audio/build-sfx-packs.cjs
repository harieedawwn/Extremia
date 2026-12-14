#!/usr/bin/env node
/*
 * Extremia combat SFX pack builder (offline, deterministic).
 *
 *   node tools/audio/build-sfx-packs.cjs [--wav-dir <dir>]
 *
 * Writes public/audio/pack_a/*.ogg (REAL FOLEY) and public/audio/pack_b/*.ogg (ANIME CINEMATIC).
 * Needs ffmpeg (libvorbis) on PATH.
 *
 * PACK A "REAL FOLEY": genuine recorded CC0 impacts from Kenney's Impact Sounds pack
 * (tools/audio/sources/kenney, kenney.nl, CC0 1.0) layered with a short sub-bass chest thump,
 * moving-air whips and a small room.
 * PACK B "ANIME CINEMATIC": fully synthesized from physical events: whip-crack transients,
 * deep sub punches, ground-slam rumble, metallic clash partials and a distorted spatial
 * thunder crack for Black Flash.
 *
 * Every sound is loudness-matched (K-weighted, loudest 100 ms). Frequent sounds sit
 * well under the heavy finishers. The runtime adds +/-4% pitch variation per play.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const C = require('./sfx-core.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(__dirname, 'sources', 'kenney');
const SR = C.SR;
const argWav = process.argv.indexOf('--wav-dir');
const WAV_DIR = argWav > 0 ? path.resolve(process.argv[argWav + 1]) : null;

/** Sound ids and variant counts shared with src/audio/sfx-packs.ts. */
const VARIANTS = {
  punch_light: 3,
  hit_medium: 3,
  hit_heavy: 3,
  whoosh_light: 3,
  whoosh_heavy: 3,
  block: 2,
  parry: 2,
  guard_break: 1,
  dash: 2,
  black_flash: 1,
};

/** Target loudness (dB, K-weighted loudest 100 ms). */
const LOUD = {
  punch_light: -15,
  hit_medium: -13,
  hit_heavy: -11,
  whoosh_light: -22,
  whoosh_heavy: -19,
  block: -16,
  parry: -13,
  guard_break: -11,
  dash: -19,
  black_flash: -9,
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const sampleCache = new Map();
/** Decodes a Kenney source file to mono Float32 at 48 kHz. */
function sample(name) {
  if (sampleCache.has(name)) return sampleCache.get(name);
  const raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', path.join(SRC, name + '.ogg'), '-f', 'f32le', '-ac', '1', '-ar', String(SR), '-']);
  const x = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4).slice();
  let peak = 1e-9;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < x.length; i++) x[i] /= peak;
  sampleCache.set(name, x);
  return x;
}

/** Optional resample by rate (pitch shift via linear interpolation). */
function rate(x, r) {
  if (Math.abs(r - 1) < 1e-4) return x;
  const n = Math.floor(x.length / r);
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * r, a = Math.floor(p), f = p - a;
    y[i] = (x[a] ?? 0) * (1 - f) + (x[a + 1] ?? 0) * f;
  }
  return y;
}

/** Adds a recorded layer: optional pitch, high-pass, low-pass and an extra decay. */
function layer(s, name, t, gain, opt = {}) {
  let x = rate(sample(name), opt.rate ?? 1);
  if (opt.hp) x = C.filt(x, 'hp', opt.hp);
  if (opt.lp) x = C.filt(x, 'lp', opt.lp);
  const env = opt.tau ? (u) => Math.exp(-u / opt.tau) : undefined;
  s.add(x, t, gain, opt.pan ?? 0, env);
}

/** Moving band of air: a swing or a whip. f(progress) gives the band center. */
function air(s, t, dur, gain, fStart, fPeak, fEnd, q = 0.7, pan = 0) {
  const x = s.noise(dur);
  const fx = (u) => {
    const p = Math.min(1, Math.max(0, u / dur));
    return p < 0.55 ? fStart + (fPeak - fStart) * (p / 0.55) : fPeak + (fEnd - fPeak) * ((p - 0.55) / 0.45);
  };
  const y = C.filt(x, 'bp', fx, q);
  const env = (u) => {
    const p = u / dur;
    return p < 0.55 ? Math.pow(p / 0.55, 1.6) : Math.pow(Math.max(0, 1 - (p - 0.55) / 0.45), 2.2);
  };
  s.add(y, t, gain, pan, env);
}

/** Low rumble: low-passed noise with a slow decay (ground, debris, thunder). */
function rumble(s, t, dur, gain, lp, tau, pan = 0) {
  const y = C.filt(C.filt(s.noise(dur), 'lp', lp), 'lp', lp);
  s.add(y, t, gain, pan, C.perc(0.006, tau));
}

/** Debris / crackle grains: many tiny filtered bursts spread over a window. */
function grains(s, t, window, count, gain, f, fJitter, tau, spread = 0.6) {
  for (let i = 0; i < count; i++) {
    const at = t + Math.pow(s.r(), 1.7) * window;
    const g = gain * (1 - (at - t) / (window * 1.15)) * s.rand(0.5, 1);
    s.burst(at, tau * s.rand(0.6, 1.4), g, 'bp', f * s.rand(1 - fJitter, 1 + fJitter), 1.4, s.rand(-spread, spread));
  }
}

/** Metallic clash: many short, uneven, slightly unsteady high partials. */
function clash(s, t, base, gain, tau, count = 7, pan = 0) {
  for (let i = 0; i < count; i++) {
    const f = base * (1 + i * 0.73 + s.rand(-0.09, 0.09));
    const wob = s.rand(2, 7);
    const g = gain * Math.pow(0.82, i) * s.rand(0.6, 1);
    s.tone(t, tau * 6, (u) => f * (1 + 0.004 * Math.sin(u * wob * 6.28)), g, C.perc(0.0006, tau * s.rand(0.5, 1.1)), pan + s.rand(-0.25, 0.25));
  }
}

/** Soft saturation drive (adds harmonics so sub hits read on small phone speakers). */
function drive(s, amount) {
  const k = Math.tanh(amount);
  for (const ch of [s.L, s.R]) for (let i = 0; i < ch.length; i++) ch[i] = Math.tanh(ch[i] * amount) / k;
}

// ---------------------------------------------------------------------------
// PACK A: REAL FOLEY (recorded Kenney CC0 impacts + sub chest thump + room)
// ---------------------------------------------------------------------------

const PACK_A = {
  punch_light(v, s) {
    layer(s, `impactPunch_medium_00${v}`, 0, 1.0, { hp: 120 });
    s.body(0.002, 95, 58, 0.03, 0.28);
    s.burst(0, 0.004, 0.25, 'hp', 2600);
    s.room(0.5, 0.12);
  },
  hit_medium(v, s) {
    layer(s, `impactPunch_heavy_00${v}`, 0, 1.0, { hp: 90 });
    layer(s, `impactSoft_medium_00${v}`, 0.003, 0.45, { lp: 2600 });
    s.body(0.002, 85, 50, 0.05, 0.36);
    s.burst(0, 0.005, 0.25, 'hp', 2200);
    s.room(0.7, 0.16);
  },
  hit_heavy(v, s) {
    layer(s, `impactPunch_heavy_00${v + 2}`, 0, 1.0, { hp: 70 });
    layer(s, `impactSoft_heavy_00${v}`, 0.004, 0.6, { lp: 2400 });
    s.body(0.003, 78, 42, 0.1, 0.5);
    s.body(0.003, 160, 80, 0.03, 0.3);
    rumble(s, 0.01, 0.6, 0.18, 300, 0.12);
    drive(s, 1.4);
    s.room(1.1, 0.2);
  },
  whoosh_light(v, s) {
    air(s, 0, 0.17 + v * 0.015, 0.9, 700, 2200 + v * 200, 900, 0.75, -0.2 + v * 0.2);
    air(s, 0.02, 0.12, 0.35, 2500, 4800, 2000, 1.2, 0.2);
  },
  whoosh_heavy(v, s) {
    air(s, 0, 0.3 + v * 0.02, 1.0, 320, 1300 + v * 120, 420, 0.65, -0.25 + v * 0.25);
    air(s, 0.04, 0.22, 0.4, 1200, 3000, 900, 1.0, 0.15);
    rumble(s, 0.12, 0.3, 0.25, 180, 0.07);
  },
  block(v, s) {
    layer(s, `impactSoft_heavy_00${v + 2}`, 0, 1.0, { hp: 140, lp: 3200 });
    layer(s, `impactPunch_medium_00${v + 3}`, 0, 0.45, { lp: 1800, tau: 0.05 });
    s.body(0.002, 120, 85, 0.03, 0.22);
    s.room(0.5, 0.1);
  },
  parry(v, s) {
    layer(s, `impactMetal_heavy_00${v}`, 0, 0.75, { hp: 400 });
    layer(s, `impactMetal_medium_00${v + 2}`, 0.004, 0.45, { hp: 900, rate: 1.12 });
    s.burst(0, 0.003, 0.55, 'hp', 4200);
    s.body(0.002, 140, 90, 0.025, 0.35);
    s.room(0.9, 0.2);
  },
  guard_break(v, s) {
    layer(s, 'impactPunch_heavy_004', 0, 0.8, { hp: 60 });
    layer(s, 'impactPlate_heavy_001', 0.008, 0.7, { hp: 300 });
    layer(s, 'impactPlate_heavy_003', 0.05, 0.4, { hp: 500, rate: 1.15 });
    s.body(0.003, 70, 38, 0.13, 0.55);
    grains(s, 0.03, 0.35, 26, 0.3, 3200, 0.5, 0.006);
    drive(s, 1.4);
    s.room(1.2, 0.2);
  },
  dash(v, s) {
    air(s, 0, 0.24, 0.9, 400, 1800 + v * 300, 600, 0.6, v ? 0.3 : -0.3);
    s.body(0.0, 110, 60, 0.03, 0.35);
    s.burst(0, 0.01, 0.25, 'lp', 900);
  },
  black_flash(v, s) {
    layer(s, 'impactPunch_heavy_000', 0, 0.9, { hp: 50 });
    layer(s, 'impactSoft_heavy_004', 0.004, 0.6, { lp: 1600 });
    s.burst(0, 0.003, 0.9, 'hp', 3000, 0.8, -0.5);
    s.burst(0.011, 0.003, 0.8, 'hp', 3600, 0.8, 0.5);
    s.body(0.004, 90, 32, 0.32, 0.75);
    rumble(s, 0.02, 1.4, 0.4, 340, 0.3);
    grains(s, 0.04, 0.6, 40, 0.26, 1800, 0.6, 0.008, 0.9);
    drive(s, 1.8);
    s.room(1.6, 0.26);
  },
};

// ---------------------------------------------------------------------------
// PACK B: ANIME CINEMATIC (fully synthesized, heavier and more theatrical)
// ---------------------------------------------------------------------------

const PACK_B = {
  punch_light(v, s) {
    s.burst(0, 0.0025, 0.9, 'hp', 3000 + v * 300);
    s.burst(0.001, 0.012, 0.7, 'bp', 1200 + v * 150, 0.9);
    s.body(0.002, 110, 55, 0.05, 0.9);
    s.burst(0.002, 0.025, 0.3, 'lp', 600);
    drive(s, 1.6);
    s.room(0.55, 0.14);
  },
  hit_medium(v, s) {
    s.burst(0, 0.0025, 0.9, 'hp', 3400);
    s.burst(0.008, 0.003, 0.75, 'hp', 2600 + v * 200);
    s.burst(0.002, 0.03, 0.6, 'bp', 700 + v * 80, 0.8);
    s.body(0.003, 95, 42, 0.09, 1.1);
    drive(s, 1.9);
    s.room(0.8, 0.18);
  },
  hit_heavy(v, s) {
    air(s, 0, 0.035, 0.5, 1500, 5000, 3000, 0.8);
    const t = 0.03;
    s.burst(t, 0.003, 1.0, 'hp', 2800);
    s.burst(t + 0.009, 0.004, 0.8, 'hp', 2000 + v * 250);
    s.burst(t + 0.002, 0.045, 0.6, 'bp', 450 + v * 60, 0.7);
    s.body(t + 0.003, 85, 32, 0.2, 1.4);
    rumble(s, t + 0.01, 0.9, 0.6, 220, 0.25);
    grains(s, t + 0.02, 0.3, 14, 0.12, 2400, 0.5, 0.006);
    drive(s, 2.3);
    s.room(1.3, 0.24);
  },
  whoosh_light(v, s) {
    air(s, 0, 0.14 + v * 0.015, 1.0, 900, 3200 + v * 250, 1200, 0.9, -0.3 + v * 0.3);
    air(s, 0.015, 0.1, 0.45, 3000, 7000, 2800, 1.4, 0.25);
  },
  whoosh_heavy(v, s) {
    air(s, 0, 0.28 + v * 0.02, 1.0, 250, 1600 + v * 150, 380, 0.7, -0.4 + v * 0.4);
    air(s, 0.05, 0.2, 0.55, 1500, 4500, 1200, 1.1, 0.3);
    rumble(s, 0.1, 0.4, 0.4, 140, 0.1);
    drive(s, 1.4);
  },
  block(v, s) {
    s.burst(0, 0.004, 0.6, 'bp', 1800, 0.9);
    s.burst(0, 0.022, 0.8, 'lp', 700 + v * 80);
    s.body(0.002, 130, 75, 0.045, 0.9);
    grains(s, 0.01, 0.08, 6, 0.15, 2500, 0.4, 0.004);
    drive(s, 1.5);
    s.room(0.6, 0.12);
  },
  parry(v, s) {
    s.burst(0, 0.002, 1.0, 'hp', 5000);
    clash(s, 0.001, 2300 + v * 180, 0.32, 0.045, 8, 0);
    clash(s, 0.004, 4100 + v * 260, 0.18, 0.03, 6, 0.2);
    air(s, 0.0, 0.16, 0.45, 9000, 6000, 1800, 1.3);
    s.body(0.002, 160, 90, 0.03, 0.5);
    s.room(1.0, 0.22);
  },
  guard_break(v, s) {
    s.burst(0, 0.003, 1.0, 'hp', 2600);
    s.burst(0.012, 0.003, 0.8, 'hp', 3400);
    clash(s, 0.002, 1700, 0.2, 0.03, 6);
    grains(s, 0.01, 0.45, 48, 0.3, 4200, 0.6, 0.005, 0.9);
    s.body(0.004, 80, 30, 0.22, 1.3);
    rumble(s, 0.01, 0.8, 0.45, 260, 0.2);
    drive(s, 2.0);
    s.room(1.3, 0.24);
  },
  dash(v, s) {
    air(s, 0, 0.2, 1.0, 500, 2600 + v * 300, 700, 0.7, v ? 0.4 : -0.4);
    s.burst(0, 0.006, 0.6, 'bp', 900, 0.8);
    s.body(0, 120, 55, 0.04, 0.6);
    drive(s, 1.4);
  },
  black_flash(v, s) {
    // Inhale of air, then a split left/right crack, a distorted sub drop and rolling thunder.
    air(s, 0, 0.09, 0.5, 600, 6000, 4000, 0.8);
    const t = 0.085;
    s.burst(t, 0.003, 1.0, 'hp', 2500, 0.8, -0.7);
    s.burst(t + 0.014, 0.003, 0.95, 'hp', 3300, 0.8, 0.7);
    s.burst(t + 0.004, 0.05, 0.8, 'bp', 380, 0.7);
    s.body(t + 0.004, 110, 26, 0.5, 1.6);
    s.body(t + 0.004, 220, 60, 0.06, 0.6);
    rumble(s, t + 0.02, 1.8, 0.9, 320, 0.45, -0.3);
    rumble(s, t + 0.06, 1.6, 0.6, 520, 0.35, 0.3);
    grains(s, t + 0.03, 0.9, 70, 0.28, 1500, 0.7, 0.01, 1.0);
    drive(s, 3.0);
    s.room(1.8, 0.3);
  },
};

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------

function render(packId, pack) {
  const outDir = path.join(ROOT, 'public', 'audio', `pack_${packId}`);
  fs.mkdirSync(outDir, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sfx-'));
  let bytes = 0;
  let seed = packId === 'a' ? 101 : 707;
  for (const [id, count] of Object.entries(VARIANTS)) {
    for (let v = 0; v < count; v++) {
      const s = new C.Snd(id === 'black_flash' ? 2.6 : 1.4, seed++);
      pack[id](v, s);
      const { L, R } = C.finish(s, LOUD[id]);
      const name = `${id}_${v + 1}`;
      const wavPath = path.join(WAV_DIR ? path.join(WAV_DIR, `pack_${packId}`) : tmp, `${name}.wav`);
      fs.mkdirSync(path.dirname(wavPath), { recursive: true });
      fs.writeFileSync(wavPath, Buffer.from(C.wav(L, R)));
      const oggPath = path.join(outDir, `${name}.ogg`);
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', wavPath, '-c:a', 'libvorbis', '-q:a', '4', '-ar', '48000', oggPath]);
      bytes += fs.statSync(oggPath).size;
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`pack_${packId}: ${Object.values(VARIANTS).reduce((a, b) => a + b, 0)} files, ${(bytes / 1024).toFixed(0)} KB`);
}

render('a', PACK_A);
render('b', PACK_B);
