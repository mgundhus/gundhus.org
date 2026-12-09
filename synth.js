// Mikael's Softsynth: the sound. Shared by synth.html (plain) and synth-css.html (styled).
const $ = id => document.getElementById(id);
const midiToHz = n => 440 * Math.pow(2, (n - 69) / 12);

// ============================================================
// Knob value (0..100) -> real units. Exponential maps feel even to the ear.
// ============================================================
const expMap = (lo, hi) => v => lo * Math.pow(hi / lo, v / 100);
const atkTime = expMap(0.001, 3), decTime = expMap(0.003, 12), cutoffHz = expMap(30, 18000);
const lfoHz = expMap(0.1, 20), glideTime = expMap(0.005, 2);
const resQ = v => v / 100 * 26;               // resonance peak in dB
const fTime = s => s < 1 ? Math.round(s * 1000) + ' ms' : s.toFixed(s < 10 ? 2 : 1) + ' s';
const fHz = h => h >= 1000 ? (h / 1000).toFixed(1) + ' kHz' : (h >= 10 ? Math.round(h) : h.toFixed(2)) + ' Hz';
const F = {
  pct: v => Math.round(v),
  atk: v => fTime(atkTime(v)), dec: v => fTime(decTime(v)),
  cut: v => fHz(cutoffHz(v)), lfo: v => fHz(lfoHz(v)),
  glide: v => v ? fTime(glideTime(v)) : 'off',
  semi: v => (v > 0 ? '+' : '') + (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) : v.toFixed(2)),
  cents: v => (v > 0 ? '+' : '') + Math.round(v) + '¢',
};
const num = (id, label, min, max, value, fmt, step) => ({ id, label, kind: 'num', min, max, value, fmt, step });
const choice = (id, label, options, value) => ({ id, label, kind: 'choice', options, value });
const toggle = (id, label, value) => ({ id, label, kind: 'toggle', value });

// ============================================================
// The three profiles: their controls, presets and sound engine
// ============================================================
// Sample sets (CC-BY 3.0): Salamander Grand Piano by Alexander Holm; the rest from tonejs-instruments by Nicholas Brosowsky.
const TJ = 'https://nbrosowsky.github.io/tonejs-instruments/samples/';
const GM = 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/';   // FluidR3 GM soundfont (Frank Wen), CC-BY 3.0
const SAMPLE_SETS = {
  'Grand piano': { base: 'https://tonejs.github.io/audio/salamander/', notes: 'A0 A1 A2 A3 A4 A5 A6 A7 C1 C2 C3 C4 C5 C6 C7 C8 Ds1 Ds2 Ds3 Ds4 Ds5 Ds6 Ds7 Fs1 Fs2 Fs3 Fs4 Fs5 Fs6 Fs7' },
  'Electric bass': { base: TJ + 'bass-electric/', notes: 'As1 As2 As3 As4 Cs1 Cs2 Cs3 Cs4 Cs5 E1 E2 E3 E4 G1 G2 G3 G4' },
  'Bassoon': { base: TJ + 'bassoon/', notes: 'A2 A3 A4 C3 C4 C5 E4 G2 G3 G4' },
  'Cello': { base: TJ + 'cello/', notes: 'A2 A3 A4 As2 As3 B2 B3 B4 C2 C3 C4 C5 Cs3 Cs4 D2 D3 D4 Ds2 Ds3 Ds4 E2 E3 E4 F2 F3 F4 Fs3 Fs4 G2 G3 G4 Gs2 Gs3 Gs4' },
  'Clarinet': { base: TJ + 'clarinet/', notes: 'As3 As4 As5 D3 D4 D5 D6 F3 F4 F5 Fs6' },
  'Contrabass': { base: TJ + 'contrabass/', notes: 'A2 As1 B3 C2 Cs3 D2 E2 E3 Fs1 Fs2 G1 Gs2 Gs3' },
  'Flute': { base: TJ + 'flute/', notes: 'A4 A5 A6 C4 C5 C6 C7 E4 E5 E6' },
  'French horn': { base: TJ + 'french-horn/', notes: 'A1 A3 C2 C4 D3 D5 Ds2 F3 F5 G2' },
  'Acoustic guitar': { base: TJ + 'guitar-acoustic/', notes: 'A2 A3 A4 As2 As3 As4 B2 B3 B4 C3 C4 C5 Cs3 Cs4 Cs5 D2 D3 D4 D5 Ds2 Ds3 Ds4 E2 E3 E4 F2 F3 F4 Fs2 Fs3 Fs4 G2 G3 G4 Gs2 Gs3 Gs4' },
  'Electric guitar': { base: TJ + 'guitar-electric/', notes: 'A2 A3 A4 A5 C3 C4 C5 C6 Cs2 Ds3 Ds4 Ds5 E2 Fs2 Fs3 Fs4 Fs5' },
  'Nylon guitar': { base: TJ + 'guitar-nylon/', notes: 'A2 A3 A4 A5 As5 B1 B2 B3 B4 Cs3 Cs4 Cs5 D2 D3 D5 Ds4 E2 E3 E4 E5 Fs2 Fs3 Fs4 Fs5 G3 G5 Gs2 Gs4 Gs5' },
  'Harmonium': { base: TJ + 'harmonium/', notes: 'A2 A3 A4 As2 As3 As4 B2 B3 B4 C2 C3 C4 C5 Cs2 Cs3 Cs4 Cs5 D2 D3 D4 D5 Ds2 Ds3 Ds4 E2 E3 E4 F2 F3 F4 Fs2 Fs3 G2 G3 G4 Gs2 Gs3 Gs4' },
  'Harp': { base: TJ + 'harp/', notes: 'A2 A4 A6 B1 B3 B5 B6 C3 C5 D2 D4 D6 D7 E1 E3 E5 F2 F4 F6 F7 G1 G3 G5' },
  'Organ': { base: TJ + 'organ/', notes: 'A1 A2 A3 A4 A5 C1 C2 C3 C4 C5 C6 Ds1 Ds2 Ds3 Ds4 Ds5 Fs1 Fs2 Fs3 Fs4 Fs5' },
  'Saxophone': { base: TJ + 'saxophone/', notes: 'A4 A5 As3 As4 B3 B4 C4 C5 Cs3 Cs4 Cs5 D3 D4 D5 Ds3 Ds4 Ds5 E3 E4 E5 F3 F4 F5 Fs3 Fs4 Fs5 G3 G4 G5 Gs3 Gs4 Gs5' },
  'Trombone': { base: TJ + 'trombone/', notes: 'As1 As2 As3 C3 C4 Cs2 Cs4 D3 D4 Ds2 Ds3 Ds4 F2 F3 F4 Gs2 Gs3' },
  'Trumpet': { base: TJ + 'trumpet/', notes: 'A3 A5 As4 C4 C6 D5 Ds4 F3 F4 F5 G4' },
  'Tuba': { base: TJ + 'tuba/', notes: 'As1 As2 As3 D3 D4 Ds2 F1 F2 F3' },
  'Violin': { base: TJ + 'violin/', notes: 'A3 A4 A5 A6 C4 C5 C6 C7 E4 E5 E6 G3 G4 G5 G6' },
  'Xylophone': { base: TJ + 'xylophone/', notes: 'C5 C6 C7 C8 G4 G5 G6 G7' },
  'Voice oohs': { base: GM + 'voice_oohs-mp3/', gain: 1.8, notes: 'A0 C1 Eb1 Gb1 A1 C2 Eb2 Gb2 A2 C3 Eb3 Gb3 A3 C4 Eb4 Gb4 A4 C5 Eb5 Gb5 A5 C6 Eb6 Gb6 A6 C7 Eb7 Gb7 A7 C8' },
  'Choir aahs': { base: GM + 'choir_aahs-mp3/', gain: 1.8, notes: 'A0 C1 Eb1 Gb1 A1 C2 Eb2 Gb2 A2 C3 Eb3 Gb3 A3 C4 Eb4 Gb4 A4 C5 Eb5 Gb5 A5 C6 Eb6 Gb6 A6 C7 Eb7 Gb7 A7 C8' },
  'Synth voice': { base: GM + 'lead_6_voice-mp3/', gain: 1.8, notes: 'A0 C1 Eb1 Gb1 A1 C2 Eb2 Gb2 A2 C3 Eb3 Gb3 A3 C4 Eb4 Gb4 A4 C5 Eb5 Gb5 A5 C6 Eb6 Gb6 A6 C7 Eb7 Gb7 A7 C8' },
  'Synth choir': { base: GM + 'synth_choir-mp3/', gain: 1.8, notes: 'A0 C1 Eb1 Gb1 A1 C2 Eb2 Gb2 A2 C3 Eb3 Gb3 A3 C4 Eb4 Gb4 A4 C5 Eb5 Gb5 A5 C6 Eb6 Gb6 A6 C7 Eb7 Gb7 A7 C8' },
};

const RANGE3 = ["16'", "8'", "4'"];
const RANGE5 = ["32'", "16'", "8'", "4'", "2'"];
const WAVES5 = ['Tri', 'Saw', 'Sqr', 'Wide', 'Narrow'];

// ---------- FM: four sine operators; the algorithm says which ones modulate which ----------
// [modulator, target] pairs, and the carriers you hear. Operator 4 has feedback in every algorithm.
const ALGOS = {
  '1': { mods: [[4, 3], [3, 2], [2, 1]], car: [1], pos: { 1: [0.5, 0], 2: [0.5, 1], 3: [0.5, 2], 4: [0.5, 3] } },
  '2': { mods: [[4, 2], [3, 2], [2, 1]], car: [1], pos: { 1: [0.5, 0], 2: [0.5, 1], 3: [0, 2], 4: [1, 2] } },
  '3': { mods: [[3, 2], [2, 1], [4, 1]], car: [1], pos: { 1: [0.5, 0], 2: [0, 1], 3: [0, 2], 4: [1, 1] } },
  '4': { mods: [[4, 3], [3, 1], [2, 1]], car: [1], pos: { 1: [0.5, 0], 2: [0, 1], 3: [1, 1], 4: [1, 2] } },
  '5': { mods: [[2, 1], [4, 3]], car: [1, 3], pos: { 1: [0, 0], 2: [0, 1], 3: [1, 0], 4: [1, 1] } },
  '6': { mods: [[4, 1], [4, 2], [4, 3]], car: [1, 2, 3], pos: { 1: [0, 0], 2: [1, 0], 3: [2, 0], 4: [1, 1] } },
  '7': { mods: [[4, 3]], car: [1, 2, 3], pos: { 1: [0, 0], 2: [1, 0], 3: [2, 0], 4: [2, 1] } },
  '8': { mods: [], car: [1, 2, 3, 4], pos: { 1: [0, 0], 2: [1, 0], 3: [2, 0], 4: [3, 0] } },
};
const OP_COLORS = ['#e0708f', '#a487e0', '#4cb8cf', '#e0b14c'];
function algoSvg(id) {
  const a = ALGOS[id], B = 20, X = c => 8 + c * 30, Y = r => 102 - r * 31;
  const ctr = n => [X(a.pos[n][0]) + B / 2, Y(a.pos[n][1]) + B / 2];
  let s = `<svg width="128" height="136" viewBox="0 0 128 136" aria-label="Algorithm ${id}">`;
  const outY = 133, cx = a.car.map(n => ctr(n)[0]);
  s += `<path d="M${Math.min(...cx)} ${outY}H${Math.max(...cx)}" stroke="currentColor" stroke-width="1.5" opacity=".6"/>`;
  for (const n of a.car) s += `<path d="M${ctr(n)[0]} ${Y(a.pos[n][1]) + B}V${outY}" stroke="currentColor" stroke-width="1.5" opacity=".6"/>`;
  for (const [m, c] of a.mods) {
    const [x1, y1] = ctr(m), [x2, y2] = ctr(c);
    s += `<path d="M${x1} ${y1 + B / 2}L${x2} ${y2 - B / 2}" stroke="currentColor" stroke-width="1.5"/>`;
  }
  const [fx, fy] = ctr(4);   // feedback loop on operator 4
  s += `<path d="M${fx + B / 2} ${fy}h5V${fy - B / 2 - 5}H${fx}v5" fill="none" stroke="currentColor" stroke-width="1.5"/>`;
  for (const n of [1, 2, 3, 4]) {
    const car = a.car.includes(n), x = X(a.pos[n][0]), y = Y(a.pos[n][1]), col = OP_COLORS[n - 1];
    s += `<rect x="${x}" y="${y}" width="${B}" height="${B}" rx="3" fill="${car ? col : '#1b1918'}" stroke="${col}" stroke-width="2"/>`;
    s += `<text x="${x + B / 2}" y="${y + 14}" text-anchor="middle" font-size="12" font-weight="700" fill="${car ? '#1b1918' : col}">${n}</text>`;
  }
  return s + '</svg>';
}
// Operator level 0-100 on a log scale like the original: every 10 steps halves the amplitude.
const opLin = l => l <= 0 ? 0 : 2 ** ((l - 100) / 10);
const opIndex = l => 13 * opLin(l);          // modulation index (how far a modulator pushes) at full level
const opParams = (i, d = {}) => [
  num(`o${i}r`, 'Ratio', 0.5, 16, d.r ?? 1, v => '×' + v, 0.5),
  num(`o${i}d`, 'Detune', -20, 20, 0, F.cents, 1),
  num(`o${i}l`, 'Level', 0, 100, d.l ?? 0, F.pct, 1),
  num(`o${i}v`, 'Velocity', 0, 100, d.v ?? 60, F.pct),
  num(`o${i}a`, 'A', 0, 100, 0, F.atk), num(`o${i}dk`, 'D', 0, 100, 70, F.dec),
  num(`o${i}s`, 'S', 0, 100, 70, F.pct), num(`o${i}rl`, 'R', 0, 100, 45, F.dec)];
// Shorthand for presets: op(1, ratio, level, velocity, A, D, S, R, detune)
const op = (i, r, l, v, a, dk, s, rl, d = 0) =>
  ({ [`o${i}r`]: r, [`o${i}l`]: l, [`o${i}v`]: v, [`o${i}a`]: a, [`o${i}dk`]: dk, [`o${i}s`]: s, [`o${i}rl`]: rl, [`o${i}d`]: d });

const PROFILES = {
  chorus: {
    name: 'Chorus Poly', sub: '6 voices · one DCO with sub-oscillator · stereo chorus · inspired by the Roland Juno-60',
    style: 'fader', engine: () => new ChorusPoly(),
    sections: [
      { title: 'LFO', color: '#e2492b', params: [
        num('lfoRate', 'Rate', 0, 100, 45, F.lfo), num('lfoDelay', 'Delay', 0, 100, 0, v => v ? fTime(v / 100 * 3) : 'off')] },
      { title: 'DCO', color: '#ef7f22', params: [
        num('lfoPitch', 'LFO', 0, 100, 0, F.pct), num('pw', 'PWM', 0, 100, 50, F.pct),
        choice('pwmMode', 'PWM src', ['LFO', 'Man'], 'LFO'), choice('range', 'Range', RANGE3, "8'"),
        toggle('pulse', 'Pulse', false), toggle('saw', 'Saw', true),
        num('sub', 'Sub', 0, 100, 0, F.pct), num('noise', 'Noise', 0, 100, 0, F.pct)] },
      { title: 'HPF', color: '#f2b62c', params: [choice('hpf', 'Freq', ['0', '1', '2', '3'], '1')] },
      { title: 'VCF', color: '#f2b62c', params: [
        num('cutoff', 'Freq', 0, 100, 60, F.cut), num('res', 'Res', 0, 100, 15, F.pct),
        num('envAmt', 'Env', 0, 100, 30, F.pct), num('lfoFilt', 'LFO', 0, 100, 0, F.pct), num('kbd', 'Kybd', 0, 100, 50, F.pct)] },
      { title: 'VCA', color: '#e2492b', params: [choice('vcaMode', 'Mode', ['Env', 'Gate'], 'Env'), num('volume', 'Level', 0, 100, 60, F.pct)] },
      { title: 'ENV', color: '#ef7f22', params: [
        num('attack', 'A', 0, 100, 5, F.atk), num('decay', 'D', 0, 100, 45, F.dec),
        num('sustain', 'S', 0, 100, 70, F.pct), num('release', 'R', 0, 100, 45, F.dec)] },
      { title: 'Chorus', color: '#8fb3d1', params: [choice('chorus', 'Mode', ['Off', 'I', 'II', 'I+II'], 'II')] },
    ],
    presets: {
      'Init': {},
      'Lush pad': { saw: true, pulse: true, pw: 65, lfoRate: 32, cutoff: 55, res: 10, envAmt: 12, attack: 62, decay: 60, sustain: 85, release: 66, chorus: 'II' },
      'Strings': { saw: true, pulse: false, lfoPitch: 18, lfoDelay: 45, cutoff: 72, res: 0, envAmt: 0, attack: 55, decay: 50, sustain: 100, release: 60, chorus: 'I+II', hpf: '2' },
      'Brass': { saw: true, sub: 30, cutoff: 34, res: 10, envAmt: 55, attack: 42, decay: 50, sustain: 65, release: 35, chorus: 'I' },
      'Bass': { saw: false, pulse: true, pwmMode: 'Man', pw: 35, sub: 85, range: "16'", hpf: '0', cutoff: 28, res: 30, envAmt: 50, attack: 0, decay: 35, sustain: 20, release: 22, chorus: 'Off' },
    },
  },

  polymod: {
    name: 'Poly-Mod 5', sub: '5 voices · two oscillators per voice · poly-mod · inspired by the Sequential Prophet-5',
    style: 'knob', engine: () => new PolyMod(),
    sections: [
      { title: 'Poly-Mod', params: [
        num('pmEnv', 'Filt env', 0, 100, 0, F.pct), num('pmOscB', 'Osc B', 0, 100, 0, F.pct),
        toggle('pmFreqA', 'Freq A', false), toggle('pmPwA', 'PW A', false), toggle('pmFilter', 'Filter', false)] },
      { title: 'LFO', params: [num('lfoRate', 'Rate', 0, 100, 45, F.lfo), num('lfoPitch', 'Pitch', 0, 100, 0, F.pct), num('lfoFilt', 'Filter', 0, 100, 0, F.pct)] },
      { title: 'Osc A', params: [
        num('aFreq', 'Freq', -12, 12, 0, F.semi, 1), toggle('aSaw', 'Saw', true), toggle('aPulse', 'Pulse', false), num('aPw', 'PW', 0, 100, 50, F.pct)] },
      { title: 'Osc B', params: [
        num('bFreq', 'Freq', -12, 12, 0, F.semi, 1), num('bFine', 'Fine', -50, 50, 8, F.cents),
        toggle('bSaw', 'Saw', true), toggle('bTri', 'Tri', false), toggle('bPulse', 'Pulse', false), num('bPw', 'PW', 0, 100, 50, F.pct)] },
      { title: 'Mixer', params: [num('aLevel', 'Osc A', 0, 100, 80, F.pct), num('bLevel', 'Osc B', 0, 100, 70, F.pct), num('noise', 'Noise', 0, 100, 0, F.pct)] },
      { title: 'Filter', params: [
        num('cutoff', 'Cutoff', 0, 100, 55, F.cut), num('res', 'Res', 0, 100, 20, F.pct),
        num('envAmt', 'Env amt', 0, 100, 40, F.pct), choice('kbd', 'Kbd', ['Off', 'Half', 'Full'], 'Half')] },
      { title: 'Filter env', params: [
        num('fAtk', 'A', 0, 100, 5, F.atk), num('fDec', 'D', 0, 100, 45, F.dec), num('fSus', 'S', 0, 100, 40, F.pct), num('fRel', 'R', 0, 100, 40, F.dec)] },
      { title: 'Amp env', params: [
        num('vAtk', 'A', 0, 100, 3, F.atk), num('vDec', 'D', 0, 100, 45, F.dec), num('vSus', 'S', 0, 100, 80, F.pct), num('vRel', 'R', 0, 100, 40, F.dec)] },
      { title: 'Master', params: [
        num('glide', 'Glide', 0, 100, 0, F.glide), num('drift', 'Drift', 0, 100, 30, F.pct), toggle('unison', 'Unison', false), num('volume', 'Volume', 0, 100, 60, F.pct)] },
    ],
    presets: {
      'Init': {},
      'Poly brass': { bFine: 10, cutoff: 34, res: 12, envAmt: 55, fAtk: 38, fDec: 50, fSus: 50, vAtk: 28, vRel: 35 },
      'Sweep lead': { aSaw: false, aPulse: true, pmEnv: 70, pmFreqA: true, fAtk: 0, fDec: 58, fSus: 0, bLevel: 35, cutoff: 66, res: 30, envAmt: 30, glide: 35, vSus: 100 },
      'FM bells': { aSaw: false, aPulse: true, bSaw: false, bTri: true, bFreq: 5, bFine: 0, bLevel: 0, pmOscB: 72, pmFreqA: true, cutoff: 80, res: 0, envAmt: 10, vAtk: 0, vDec: 72, vSus: 0, vRel: 70 },
      'Unison lead': { unison: true, bFine: 14, cutoff: 50, res: 35, envAmt: 45, glide: 38, drift: 60, vSus: 100 },
    },
  },

  ladder: {
    name: 'Ladder Mono', sub: 'monophonic · three oscillators · ladder filter · inspired by the Minimoog Model D',
    style: 'knob', engine: () => new LadderMono(),
    sections: [
      { title: 'Controllers', color: '#8fb3d1', params: [
        num('glide', 'Glide', 0, 100, 0, F.glide), num('modAmt', 'Mod amt', 0, 100, 0, F.pct),
        choice('modSrc', 'Mod src', ['Osc 3', 'Noise'], 'Osc 3'), toggle('modPitch', 'Osc mod', false), toggle('modFilt', 'Filt mod', false)] },
      { title: 'Osc 1', params: [choice('o1Range', 'Range', RANGE5, "8'"), choice('o1Wave', 'Wave', WAVES5, 'Saw')] },
      { title: 'Osc 2', params: [choice('o2Range', 'Range', RANGE5, "8'"), num('o2Tune', 'Tune', -7, 7, 0.1, F.semi), choice('o2Wave', 'Wave', WAVES5, 'Saw')] },
      { title: 'Osc 3', params: [choice('o3Range', 'Range', RANGE5, "16'"), num('o3Tune', 'Tune', -7, 7, -0.08, F.semi),
        choice('o3Wave', 'Wave', WAVES5, 'Sqr'), toggle('o3Kbd', 'Kbd ctrl', true)] },
      { title: 'Mixer', params: [
        num('m1', 'Osc 1', 0, 100, 80, F.pct), num('m2', 'Osc 2', 0, 100, 70, F.pct), num('m3', 'Osc 3', 0, 100, 50, F.pct),
        num('mNoise', 'Noise', 0, 100, 0, F.pct), num('drive', 'Overload', 0, 100, 20, F.pct)] },
      { title: 'Filter', params: [
        num('cutoff', 'Cutoff', 0, 100, 40, F.cut), num('res', 'Emphasis', 0, 100, 30, F.pct), num('envAmt', 'Contour', 0, 100, 45, F.pct),
        choice('kbd', 'Kbd', ['Off', '1/3', '2/3', 'Full'], '1/3'),
        num('fAtk', 'Attack', 0, 100, 3, F.atk), num('fDec', 'Decay', 0, 100, 40, F.dec), num('fSus', 'Sustain', 0, 100, 30, F.pct)] },
      { title: 'Loudness', params: [
        num('lAtk', 'Attack', 0, 100, 0, F.atk), num('lDec', 'Decay', 0, 100, 40, F.dec), num('lSus', 'Sustain', 0, 100, 90, F.pct),
        toggle('decaySw', 'Release', true)] },
      { title: 'Output', params: [num('volume', 'Volume', 0, 100, 60, F.pct)] },
    ],
    presets: {
      'Init': {},
      'Fat bass': { o1Range: "16'", o2Range: "16'", o3Range: "32'", cutoff: 30, res: 25, envAmt: 52, fDec: 35, fSus: 15, drive: 45 },
      'Lead': { o2Tune: 0.12, o3Range: "4'", o3Tune: 0, m3: 30, cutoff: 55, res: 45, envAmt: 35, glide: 35, lSus: 100 },
      'Wobble': { o3Kbd: false, o3Wave: 'Tri', o3Range: "8'", o3Tune: 0, m3: 0, modAmt: 45, modFilt: true, cutoff: 50, res: 55, envAmt: 10, o1Range: "16'", o2Range: "16'" },
      'Vibrato lead': { o3Kbd: false, o3Wave: 'Tri', o3Range: "4'", o3Tune: 0, m3: 0, modAmt: 20, modPitch: true, o2Tune: 0.05, cutoff: 60, res: 35, glide: 25, lSus: 100 },
    },
  },

  fm: {
    name: 'FM Four', sub: '8 voices · four sine operators · 8 algorithms · operator feedback · inspired by the Yamaha DX7',
    style: 'knob', engine: () => new FMFour(),
    sections: [
      { title: 'Algorithm', params: [{ ...choice('algo', '', Object.keys(ALGOS), '1'), view: algoSvg }] },
      { title: 'Feedback', params: [num('feedback', 'Op 4', 0, 100, 0, F.pct)] },
      { title: 'Vibrato', params: [num('vibRate', 'Rate', 0, 100, 72, F.lfo), num('vibDepth', 'Depth', 0, 100, 0, F.pct)] },
      { title: 'Global', params: [
        num('transpose', 'Transpose', -24, 24, 0, F.semi, 1), num('rateScale', 'Key rate', 0, 100, 40, F.pct),
        num('volume', 'Volume', 0, 100, 60, F.pct)] },
      { title: 'Operator 1', color: OP_COLORS[0], params: opParams(1, { l: 100, v: 30 }) },
      { title: 'Operator 2', color: OP_COLORS[1], params: opParams(2) },
      { title: 'Operator 3', color: OP_COLORS[2], params: opParams(3) },
      { title: 'Operator 4', color: OP_COLORS[3], params: opParams(4) },
    ],
    presets: {
      'Init': {},
      'E. piano': { algo: '5', rateScale: 55,
        ...op(1, 1, 100, 35, 0, 86, 0, 50, -3), ...op(2, 1, 74, 85, 0, 74, 0, 45),
        ...op(3, 1, 82, 50, 0, 72, 0, 45, 4), ...op(4, 14, 66, 95, 0, 44, 0, 30) },
      'FM bass': { algo: '3', feedback: 65, rateScale: 30,
        ...op(1, 0.5, 100, 40, 0, 70, 45, 22), ...op(2, 0.5, 76, 70, 0, 48, 25, 22),
        ...op(3, 1, 0, 0, 0, 70, 70, 45), ...op(4, 0.5, 64, 50, 0, 55, 30, 22) },
      'Bells': { algo: '5', rateScale: 40,
        ...op(1, 1, 100, 30, 0, 92, 0, 85), ...op(2, 3.5, 72, 60, 0, 86, 0, 80),
        ...op(3, 2, 80, 30, 0, 90, 0, 85, 3), ...op(4, 9.5, 62, 60, 0, 80, 0, 70) },
      'Brass': { algo: '1', feedback: 55, vibRate: 70, vibDepth: 12,
        ...op(1, 1, 100, 30, 40, 60, 85, 40), ...op(2, 1, 78, 70, 46, 55, 70, 40),
        ...op(3, 1, 62, 40, 40, 50, 60, 40), ...op(4, 1, 40, 0, 30, 60, 80, 40) },
      'Marimba': { algo: '5', rateScale: 60,
        ...op(1, 1, 100, 40, 0, 58, 0, 40), ...op(2, 4, 56, 70, 0, 32, 0, 30),
        ...op(3, 4, 58, 40, 0, 38, 0, 30), ...op(4, 10, 48, 70, 0, 22, 0, 20) },
      'Glass pad': { algo: '7', feedback: 20, vibRate: 66, vibDepth: 10,
        ...op(1, 1, 92, 20, 62, 80, 80, 70, -6), ...op(2, 2, 72, 20, 66, 80, 75, 72, 6),
        ...op(3, 1, 86, 20, 70, 85, 80, 72, 3), ...op(4, 5, 58, 40, 72, 88, 55, 70) },
    },
  },

  sampler: {
    name: 'Sampler', sub: 'Samples: Salamander Grand Piano (Alexander Holm) · tonejs-instruments (Nicholas Brosowsky) · voices: FluidR3 GM (Frank Wen) · CC-BY 3.0',
    style: 'knob', engine: () => new Sampler(),
    sections: [
      { title: 'Instrument', params: [choice('instrument', '', Object.keys(SAMPLE_SETS), 'Grand piano')] },
      { title: 'Pitch', params: [num('transpose', 'Transpose', -24, 24, 0, F.semi, 1), num('fine', 'Fine', -50, 50, 0, F.cents)] },
      { title: 'Amp', params: [
        num('attack', 'Attack', 0, 100, 0, F.atk), num('decay', 'Decay', 0, 100, 50, F.dec), num('sustain', 'Sustain', 0, 100, 100, F.pct),
        num('release', 'Release', 0, 100, 55, F.dec), num('velSens', 'Velocity', 0, 100, 60, F.pct)] },
      { title: 'Filter', params: [num('cutoff', 'Cutoff', 0, 100, 100, F.cut), num('res', 'Res', 0, 100, 0, F.pct)] },
      { title: 'Reverb', params: [num('revMix', 'Mix', 0, 100, 20, F.pct), num('revSize', 'Size', 0, 100, 40, v => fTime(0.4 + v / 100 * 5.6))] },
      { title: 'Output', params: [num('volume', 'Volume', 0, 100, 60, F.pct)] },
    ],
    presets: {
      'Init': {},
      'Concert hall': { instrument: 'Grand piano', revMix: 38, revSize: 70, release: 62 },
      'Slow strings': { instrument: 'Cello', attack: 58, release: 66, revMix: 40, revSize: 65 },
      'Harp': { instrument: 'Harp', revMix: 45, revSize: 75, release: 70 },
      '90s vox': { instrument: 'Voice oohs', attack: 8, release: 58, revMix: 38, revSize: 60, cutoff: 85 },
      'Muted horn': { instrument: 'French horn', attack: 25, cutoff: 62, revMix: 30 },
    },
  },
};

// ============================================================
// Audio building blocks
// ============================================================
let ctx, master, analyser;
const put = (param, v, now) => now ? (param.value = v) : param.setTargetAtTime(v, ctx.currentTime, 0.012);
const gainN = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
const constN = (v = 0) => { const c = ctx.createConstantSource(); c.offset.value = v; c.start(); return c; };
const osc = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; };
const vol = () => (V.volume / 100) ** 2;

let noiseBuf;
function noiseSrc() {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(); return s;
}

// Pulse wave made from a saw the way analog synths do it: compare the saw against a level.
// Moving that level changes the pulse width (PWM).
let _pc;
function pulseFrom(saw) {
  if (!_pc) { _pc = new Float32Array(2049); for (let i = 0; i < 2049; i++) _pc[i] = Math.tanh((i / 1024 - 1) * 40); }
  const sum = gainN(1), half = gainN(0.5), offset = constN(0), sh = ctx.createWaveShaper();
  sh.curve = _pc; saw.connect(half).connect(sum); offset.connect(sum); sum.connect(sh);
  return { out: sh, sum, offset };
}
// Band-limited fixed-width pulse, for the mono synth's wave switch.
function pulseWave(d) {
  const N = 128, re = new Float32Array(N), im = new Float32Array(N);
  for (let n = 1; n < N; n++) {
    const a = 2 / (n * Math.PI) * Math.sin(n * Math.PI * d);
    re[n] = a * Math.cos(n * Math.PI * d); im[n] = a * Math.sin(n * Math.PI * d);
  }
  return ctx.createPeriodicWave(re, im);
}
function driveCurve() {
  const c = new Float32Array(2049);
  for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1; c[i] = Math.tanh(2 * x) / Math.tanh(2); }
  return c;
}

// 24 dB/octave lowpass: two 12 dB filters in a row, resonance on the second.
// Modulation goes into .detune (cents), so envelopes and LFOs sweep musically.
function ladder() {
  const a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter();
  a.type = b.type = 'lowpass'; a.Q.value = -3; a.connect(b);
  return { a, b, in: a, out: b,
    mod: n => { n.connect(a.detune); n.connect(b.detune); },
    freq: (hz, now) => { put(a.frequency, hz, now); put(b.frequency, hz, now); },
    res: (q, now) => put(b.Q, q, now) };
}

// ADSR envelope as a signal (0..1), so one envelope can drive many destinations.
class Env {
  constructor() { this.c = constN(0); this.p = this.c.offset; this.fresh = true; }
  connect(n) { this.c.connect(n); return n; }
  gate(t, a, d, s) {
    const p = this.p;
    if (this.fresh) { p.setValueAtTime(0, t); this.fresh = false; } else p.cancelAndHoldAtTime(t);
    const top = t + Math.max(a, 0.002);
    p.linearRampToValueAtTime(1, top);
    p.setTargetAtTime(s, top, Math.max(d, 0.002) / 3);
  }
  release(t, r) { this.p.cancelAndHoldAtTime(t); this.p.setTargetAtTime(0, t, Math.max(r, 0.003) / 4); }
}

// ============================================================
// Polyphonic engine base: voice allocation and stealing
// ============================================================
class PolyEngine {
  constructor(max) { this.max = max; this.active = new Map(); this.lastNote = null; this.out = gainN(vol()); this.out.connect(master); }
  need() { return 1; }
  count() { let c = 0; for (const vs of this.active.values()) c += vs.length; return c; }
  makeVoices(note, vel, t) { return [this.voice(note, vel, t, 0, 1)]; }
  noteOn(note, vel) {
    const t = ctx.currentTime;
    if (this.active.has(note)) this.end(note, t, true);
    // Steal the oldest note when we run out of voices.
    while (this.active.size && this.count() + this.need() > this.max) this.end(this.active.keys().next().value, t, true);
    this.active.set(note, this.makeVoices(note, vel, t));
    this.lastNote = note;
  }
  noteOff(note) { if (this.active.has(note)) this.end(note, ctx.currentTime, false); }
  end(note, t, fast) { for (const v of this.active.get(note)) v.release(t, fast); this.active.delete(note); }
  update() {
    put(this.out.gain, vol());
    this.updateShared();
    for (const vs of this.active.values()) vs.forEach(v => v.apply(false));
  }
  allOff() { for (const n of [...this.active.keys()]) this.noteOff(n); }
  dispose() {
    const t = ctx.currentTime;
    for (const n of [...this.active.keys()]) this.end(n, t, true);
    put(this.out.gain, 0);
    setTimeout(() => { this.out.disconnect(); this.cleanup(); }, 400);
  }
}

// ---------- Chorus Poly: one DCO (saw + pulse + sub + noise) -> HPF -> VCF -> VCA -> chorus ----------
class ChorusPoly extends PolyEngine {
  constructor() {
    super(6);
    this.lfo = osc('triangle', 1); this.lfo.start();
    this.noise = noiseSrc();
    // Stereo chorus: two short delays whose times wobble in opposite directions.
    this.bus = gainN(1); this.dry = gainN(1); this.wet = gainN(0);
    this.bus.connect(this.dry).connect(this.out);
    this.cLfo = osc('triangle', 0.5); this.cLfo.start();
    this.delays = [-1, 1].map(side => {
      const d = ctx.createDelay(0.05), pan = new StereoPannerNode(ctx, { pan: side }), depth = gainN(0);
      d.delayTime.value = 0.0035;
      this.bus.connect(d).connect(pan).connect(this.wet);
      this.cLfo.connect(depth).connect(d.delayTime);
      return { depth, side };
    });
    this.wet.connect(this.out);
    this.updateShared();
  }
  updateShared() {
    put(this.lfo.frequency, lfoHz(V.lfoRate));
    const m = { 'Off': null, 'I': [0.5, 0.0017], 'II': [0.83, 0.0021], 'I+II': [8, 0.0004] }[V.chorus];
    put(this.wet.gain, m ? 0.75 : 0); put(this.dry.gain, m ? 0.8 : 1);
    if (m) { put(this.cLfo.frequency, m[0]); for (const x of this.delays) put(x.depth.gain, m[1] * x.side); }
  }
  cleanup() { this.lfo.stop(); this.cLfo.stop(); this.noise.stop(); }
  voice(note, vel, t) {
    const p = V, f = midiToHz(note + 12 * (RANGE3.indexOf(p.range) - 1));
    const saw = osc('sawtooth', f), sub = osc('square', f / 2);
    saw.detune.value = sub.detune.value = (Math.random() - 0.5) * 3;   // DCOs are stable, but not perfect
    const pw = pulseFrom(saw);
    const gSaw = gainN(), gPulse = gainN(), gSub = gainN(), gNoise = gainN();
    saw.connect(gSaw); pw.out.connect(gPulse); sub.connect(gSub); this.noise.connect(gNoise);
    const hpf = ctx.createBiquadFilter(); hpf.type = 'highpass';
    for (const g of [gSaw, gPulse, gSub, gNoise]) g.connect(hpf);
    const lp = ladder(); hpf.connect(lp.in);
    const vca = gainN(0); lp.out.connect(vca).connect(this.bus);

    const env = new Env(), amp = new Env();
    const envF = gainN(); env.connect(envF); lp.mod(envF);
    amp.connect(gainN(0.5 * (0.35 + 0.65 * vel))).connect(vca.gain);

    // LFO, faded in after the delay time
    const lfoIn = gainN(0); this.lfo.connect(lfoIn);
    lfoIn.gain.setValueAtTime(0, t); lfoIn.gain.linearRampToValueAtTime(1, t + 0.005 + p.lfoDelay / 100 * 3);
    const lfoPitch = gainN(), lfoPw = gainN(), lfoF = gainN();
    lfoIn.connect(lfoPitch); lfoPitch.connect(saw.detune); lfoPitch.connect(sub.detune);
    lfoIn.connect(lfoPw).connect(pw.sum);
    lfoIn.connect(lfoF); lp.mod(lfoF);

    const apply = init => {
      const p = V;
      put(gSaw.gain, p.saw ? 0.3 : 0, init); put(gPulse.gain, p.pulse ? 0.3 : 0, init);
      put(gSub.gain, p.sub / 100 * 0.3, init); put(gNoise.gain, p.noise / 100 * 0.25, init);
      const lfoMode = p.pwmMode === 'LFO', w = p.pw / 100 * 0.45;
      put(pw.offset.offset, lfoMode ? w / 2 : w, init); put(lfoPw.gain, lfoMode ? w / 2 : 0, init);
      put(lfoPitch.gain, (p.lfoPitch / 100) ** 2 * 150, init);
      put(hpf.frequency, [10, 140, 300, 650][+p.hpf], init);
      lp.freq(cutoffHz(p.cutoff) * 2 ** ((p.kbd / 100) * (note - 60) / 12), init);
      lp.res(resQ(p.res), init);
      put(envF.gain, p.envAmt / 100 * 6000, init);
      put(lfoF.gain, p.lfoFilt / 100 * 2400, init);
    };
    apply(true);
    const A = atkTime(p.attack), D = decTime(p.decay), S = p.sustain / 100;
    env.gate(t, A, D, S);
    p.vcaMode === 'Gate' ? amp.gate(t, 0.002, 0.01, 1) : amp.gate(t, A, D, S);
    saw.start(t); sub.start(t);
    const srcs = [saw, sub, pw.offset, env.c, amp.c];
    saw.onended = () => { this.lfo.disconnect(lfoIn); this.noise.disconnect(gNoise); vca.disconnect(); };
    return { apply, release: (t, fast) => {
      const R = decTime(V.release), r = fast ? 0.01 : (V.vcaMode === 'Gate' ? 0.008 : R);
      amp.release(t, r); env.release(t, fast ? 0.01 : R);
      srcs.forEach(s => s.stop(t + r * 1.5 + 0.05));
    } };
  }
}

// ---------- Poly-Mod 5: two VCOs -> mixer -> 4-pole filter -> VCA, with poly-mod routing ----------
class PolyMod extends PolyEngine {
  constructor() { super(5); this.lfo = osc('triangle', 1); this.lfo.start(); this.noise = noiseSrc(); this.updateShared(); }
  updateShared() { put(this.lfo.frequency, lfoHz(V.lfoRate)); }
  cleanup() { this.lfo.stop(); this.noise.stop(); }
  need() { return V.unison ? 5 : 1; }
  makeVoices(note, vel, t) {
    if (!V.unison) return [this.voice(note, vel, t, 0, 1)];
    return [-2, -1, 0, 1, 2].map(i => this.voice(note, vel, t, i * 0.07, 0.45));   // all five voices, spread
  }
  voice(note, vel, t, uni, lvl) {
    const p = V;
    const oA = osc('sawtooth', 1), oB = osc('sawtooth', 1), tB = osc('triangle', 1);
    // Analog drift: every voice is a little out of tune, differently.
    oA.detune.value = (Math.random() - 0.5) * p.drift / 100 * 24 + uni * 100;
    oB.detune.value = tB.detune.value = (Math.random() - 0.5) * p.drift / 100 * 24 + uni * 100;
    const freqs = () => [midiToHz(note + V.aFreq), midiToHz(note + V.bFreq + V.bFine / 100)];
    const [fa, fb] = freqs();
    if (p.glide > 0 && this.lastNote != null) {
      const r = 2 ** ((this.lastNote - note) / 12), g = glideTime(p.glide) / 3;
      for (const [o, f] of [[oA, fa], [oB, fb], [tB, fb]]) { o.frequency.setValueAtTime(f * r, t); o.frequency.setTargetAtTime(f, t, g); }
    } else { oA.frequency.value = fa; oB.frequency.value = tB.frequency.value = fb; }

    const pA = pulseFrom(oA), pB = pulseFrom(oB);
    const gAs = gainN(), gAp = gainN(), gBs = gainN(), gBt = gainN(), gBp = gainN(), gN = gainN();
    const mixA = gainN(), bSum = gainN(1), mixB = gainN();
    oA.connect(gAs).connect(mixA); pA.out.connect(gAp).connect(mixA);
    oB.connect(gBs).connect(bSum); tB.connect(gBt).connect(bSum); pB.out.connect(gBp).connect(bSum);
    bSum.connect(mixB); this.noise.connect(gN);
    const lp = ladder(); mixA.connect(lp.in); mixB.connect(lp.in); gN.connect(lp.in);
    const vca = gainN(0); lp.out.connect(vca).connect(this.out);

    const fenv = new Env(), venv = new Env();
    const fAmt = gainN(); fenv.connect(fAmt); lp.mod(fAmt);
    venv.connect(gainN(0.5 * lvl * (0.35 + 0.65 * vel))).connect(vca.gain);

    // Poly-mod: filter envelope and osc B (at audio rate) modulate osc A's pitch / pulse width / the filter.
    const pmE = gainN(), pmB = gainN(), pm = gainN(1);
    fenv.connect(pmE).connect(pm); bSum.connect(pmB).connect(pm);
    const toF = gainN(), toPw = gainN(), toFl = gainN();
    pm.connect(toF).connect(oA.detune); pm.connect(toPw).connect(pA.sum); pm.connect(toFl); lp.mod(toFl);

    const lP = gainN(), lF = gainN(); this.lfo.connect(lP); this.lfo.connect(lF);
    for (const o of [oA, oB, tB]) lP.connect(o.detune);
    lp.mod(lF);

    const apply = init => {
      const p = V;
      if (!init) { const [fa, fb] = freqs(); put(oA.frequency, fa); put(oB.frequency, fb); put(tB.frequency, fb); }
      put(gAs.gain, p.aSaw ? 0.3 : 0, init); put(gAp.gain, p.aPulse ? 0.3 : 0, init);
      put(gBs.gain, p.bSaw ? 0.3 : 0, init); put(gBt.gain, p.bTri ? 0.35 : 0, init); put(gBp.gain, p.bPulse ? 0.3 : 0, init);
      put(pA.offset.offset, (p.aPw - 50) / 100 * 0.9, init); put(pB.offset.offset, (p.bPw - 50) / 100 * 0.9, init);
      put(mixA.gain, p.aLevel / 100, init); put(mixB.gain, p.bLevel / 100, init); put(gN.gain, p.noise / 100 * 0.3, init);
      lp.freq(cutoffHz(p.cutoff) * 2 ** ({ Off: 0, Half: 0.5, Full: 1 }[p.kbd] * (note - 60) / 12), init);
      lp.res(resQ(p.res), init);
      put(fAmt.gain, p.envAmt / 100 * 6000, init);
      put(pmE.gain, p.pmEnv / 100, init); put(pmB.gain, (p.pmOscB / 100) ** 2, init);
      put(toF.gain, p.pmFreqA ? 3600 : 0, init); put(toPw.gain, p.pmPwA ? 0.45 : 0, init); put(toFl.gain, p.pmFilter ? 3600 : 0, init);
      put(lP.gain, (p.lfoPitch / 100) ** 2 * 200, init); put(lF.gain, p.lfoFilt / 100 * 2400, init);
    };
    apply(true);
    fenv.gate(t, atkTime(p.fAtk), decTime(p.fDec), p.fSus / 100);
    venv.gate(t, atkTime(p.vAtk), decTime(p.vDec), p.vSus / 100);
    oA.start(t); oB.start(t); tB.start(t);
    const srcs = [oA, oB, tB, pA.offset, pB.offset, fenv.c, venv.c];
    oA.onended = () => { this.lfo.disconnect(lP); this.lfo.disconnect(lF); this.noise.disconnect(gN); vca.disconnect(); };
    return { apply, release: (t, fast) => {
      const r = fast ? 0.01 : decTime(V.vRel);
      venv.release(t, r); fenv.release(t, fast ? 0.01 : decTime(V.fRel));
      srcs.forEach(s => s.stop(t + r * 1.5 + 0.05));
    } };
  }
}

// ---------- FM Four: four sine operators per voice, wired by the chosen algorithm ----------
// A modulator's output is added to its target's frequency, so it wobbles the target's pitch
// at audio rate; that wobble is heard as new harmonics. More modulator level = brighter.
// Operator 4 feeds back into itself. Its waveform then follows y = sin(θ + β·y), which bends
// the sine toward a saw. We solve that once per feedback amount and play it as a wavetable.
const fbWaves = {};
function fbWave(fb) {
  const k = Math.round(fb);
  if (fbWaves[k]) return fbWaves[k];
  const b = 0.99 * k / 100, N = 1024, H = 64, y = new Float32Array(N);
  for (let i = 0; i < N; i++) {   // solve φ − β·sin φ = θ for φ (always one answer while β < 1)
    const th = 2 * Math.PI * i / N; let lo = th - b, hi = th + b;
    for (let j = 0; j < 40; j++) { const m = (lo + hi) / 2; (m - b * Math.sin(m) < th) ? lo = m : hi = m; }
    y[i] = Math.sin((lo + hi) / 2);
  }
  const re = new Float32Array(H), im = new Float32Array(H);
  for (let n = 1; n < H; n++) { let s = 0; for (let i = 0; i < N; i++) s += y[i] * Math.sin(2 * Math.PI * n * i / N); im[n] = 2 * s / N; }
  return fbWaves[k] = ctx.createPeriodicWave(re, im);
}

class FMFour extends PolyEngine {
  constructor() { super(8); this.lfo = osc('sine', 5); this.lfo.start(); this.updateShared(); }
  updateShared() { put(this.lfo.frequency, lfoHz(V.vibRate)); }
  cleanup() { this.lfo.stop(); }
  voice(note, vel, t) {
    const p = V, alg = ALGOS[p.algo];
    // Keyboard rate scaling: higher notes decay faster, as on a real piano or bell.
    const rs = 2 ** (-(p.rateScale / 100) * (note - 60) / 18);
    const vib = gainN(); this.lfo.connect(vib);
    const out = gainN(0.5 / Math.sqrt(alg.car.length)); out.connect(this.out);
    const ops = [1, 2, 3, 4].map(i => {
      const o = osc('sine', 1), amp = gainN(0), scale = gainN(0), env = new Env();
      o.connect(amp); env.connect(scale).connect(amp.gain); vib.connect(o.detune);
      return { i, k: 'o' + i, o, amp, scale, env, car: alg.car.includes(i) };
    });
    for (const [m, c] of alg.mods) ops[m - 1].amp.connect(ops[c - 1].o.frequency);
    for (const c of alg.car) ops[c - 1].amp.connect(out);
    let fb = -1;
    const apply = init => {
      const p = V, f0 = midiToHz(note + p.transpose);
      put(vib.gain, (p.vibDepth / 100) ** 2 * 60, init);
      if (fb !== Math.round(p.feedback)) { fb = Math.round(p.feedback); ops[3].o.setPeriodicWave(fbWave(fb)); }
      for (const x of ops) {
        const fr = f0 * p[x.k + 'r'], vs = p[x.k + 'v'] / 100, velF = 1 - vs + vs * vel;
        put(x.o.frequency, fr, init); put(x.o.detune, p[x.k + 'd'], init);
        // A carrier's level is loudness; a modulator's is how many Hz it pushes its target's pitch.
        const amt = x.car ? opLin(p[x.k + 'l']) : opIndex(p[x.k + 'l']) * fr * 2 ** (p[x.k + 'd'] / 1200);
        put(x.scale.gain, amt * velF, init);
      }
    };
    apply(true);
    for (const x of ops) {
      x.env.gate(t, atkTime(p[x.k + 'a']), decTime(p[x.k + 'dk']) * rs, p[x.k + 's'] / 100);
      x.o.start(t);
    }
    ops[0].o.onended = () => { this.lfo.disconnect(vib); out.disconnect(); };
    return { apply, release: (t, fast) => {
      let end = 0.01;
      for (const x of ops) {
        const r = fast ? 0.01 : decTime(V[x.k + 'rl']) * rs;
        x.env.release(t, r); if (x.car) end = Math.max(end, r);
      }
      for (const x of ops) { x.o.stop(t + end * 1.5 + 0.05); x.env.c.stop(t + end * 1.5 + 0.05); }
    } };
  }
}

// ---------- Ladder Mono: three VCOs -> mixer -> overdrive -> ladder filter -> VCA, one voice ----------
class LadderMono {
  constructor() {
    this.out = gainN(vol()); this.out.connect(master);
    this.stack = []; this.lastNote = null; this.pitchNote = 48;
    this.waves = { Tri: 'triangle', Saw: 'sawtooth', Sqr: 'square', Wide: pulseWave(0.28), Narrow: pulseWave(0.1) };
    this.o = [0, 1, 2].map(() => { const o = osc('sawtooth', 110); o.start(); return o; });
    this.g = this.o.map(o => { const g = gainN(); o.connect(g); return g; });
    this.noise = noiseSrc(); this.gN = gainN(); this.noise.connect(this.gN);
    this.mix = gainN(1); [...this.g, this.gN].forEach(g => g.connect(this.mix));
    // "Overload": push the mixer into a soft clipper before the filter.
    this.pre = gainN(1); this.post = gainN(0.7);
    this.shaper = ctx.createWaveShaper(); this.shaper.curve = driveCurve(); this.shaper.oversample = '2x';
    this.mix.connect(this.pre).connect(this.shaper).connect(this.post);
    this.lp = ladder(); this.post.connect(this.lp.in);
    this.vca = gainN(0); this.lp.out.connect(this.vca).connect(this.out);
    this.fenv = new Env(); this.lenv = new Env();
    this.fAmt = gainN(); this.fenv.connect(this.fAmt); this.lp.mod(this.fAmt);
    this.lenv.connect(gainN(0.45)).connect(this.vca.gain);
    // Modulation: osc 3 (as an LFO or at audio rate) or smoothed noise -> osc 1+2 pitch and/or filter.
    const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 40;
    this.m3 = gainN(); this.mN = gainN(); this.o[2].connect(this.m3); this.noise.connect(nf).connect(this.mN);
    this.modBus = gainN(1); this.m3.connect(this.modBus); this.mN.connect(this.modBus);
    this.modP = gainN(); this.modF = gainN(); this.modBus.connect(this.modP); this.modBus.connect(this.modF);
    this.modP.connect(this.o[0].detune); this.modP.connect(this.o[1].detune); this.lp.mod(this.modF);
    this.apply(true);
  }
  apply(init) {
    const p = V;
    this.o.forEach((o, i) => { const w = this.waves[p['o' + (i + 1) + 'Wave']]; typeof w === 'string' ? (o.type = w) : o.setPeriodicWave(w); });
    put(this.o[1].detune, p.o2Tune * 100, init); put(this.o[2].detune, p.o3Tune * 100, init);
    ['m1', 'm2', 'm3'].forEach((k, i) => put(this.g[i].gain, p[k] / 100 * 0.22, init));
    put(this.gN.gain, p.mNoise / 100 * 0.25, init);
    put(this.pre.gain, 1 + p.drive / 100 * 5, init); put(this.post.gain, 0.8 / (1 + p.drive / 100 * 1.2), init);
    this.lp.res(resQ(p.res), init);
    put(this.fAmt.gain, p.envAmt / 100 * 6000, init);
    const amt = p.modAmt / 100;
    put(this.m3.gain, p.modSrc === 'Osc 3' ? 1 : 0, init); put(this.mN.gain, p.modSrc === 'Noise' ? 6 : 0, init);
    put(this.modP.gain, p.modPitch ? amt * amt * 1200 : 0, init); put(this.modF.gain, p.modFilt ? amt * 4800 : 0, init);
    this.setPitch(this.pitchNote, ctx.currentTime, false, init);
  }
  setPitch(note, t, glide, init) {
    const p = V; this.pitchNote = note;
    const g = glide && p.glide > 0 ? glideTime(p.glide) / 3 : 0.004;
    const go = (prm, v) => { if (init) { prm.value = v; return; } prm.cancelAndHoldAtTime(t); prm.setTargetAtTime(v, t, g); };
    this.o.forEach((o, i) => {
      const r = RANGE5.indexOf(p['o' + (i + 1) + 'Range']);
      // Osc 3 with keyboard control off runs free at a low rate: an LFO.
      go(o.frequency, i === 2 && !p.o3Kbd ? 2 ** (r - 1) : midiToHz(note + 12 * (r - 2)));
    });
    const kt = { Off: 0, '1/3': 1 / 3, '2/3': 2 / 3, Full: 1 }[p.kbd];
    const fc = cutoffHz(p.cutoff) * 2 ** (kt * (note - 60) / 12);
    go(this.lp.a.frequency, fc); go(this.lp.b.frequency, fc);
  }
  // Last-note priority, legato: holding a key and playing another slides without retriggering.
  noteOn(note) {
    const t = ctx.currentTime, legato = this.stack.length > 0;
    this.stack = this.stack.filter(n => n !== note); this.stack.push(note);
    this.setPitch(note, t, this.lastNote != null);
    if (!legato) {
      const p = V;
      this.fenv.gate(t, atkTime(p.fAtk), decTime(p.fDec), p.fSus / 100);
      this.lenv.gate(t, atkTime(p.lAtk), decTime(p.lDec), p.lSus / 100);
    }
    this.lastNote = note;
  }
  noteOff(note) {
    const top = this.stack.at(-1) === note, t = ctx.currentTime;
    this.stack = this.stack.filter(n => n !== note);
    if (!this.stack.length) {
      const p = V;   // "Release" switch: release uses the decay time, otherwise it stops short
      this.fenv.release(t, p.decaySw ? decTime(p.fDec) : 0.02);
      this.lenv.release(t, p.decaySw ? decTime(p.lDec) : 0.02);
    } else if (top) { this.setPitch(this.stack.at(-1), t, true); this.lastNote = this.stack.at(-1); }
  }
  update() { put(this.out.gain, vol()); this.apply(false); }
  allOff() { for (const n of [...this.stack]) this.noteOff(n); }
  dispose() {
    put(this.out.gain, 0);
    setTimeout(() => { this.o.forEach(o => o.stop()); this.noise.stop(); this.fenv.c.stop(); this.lenv.c.stop(); this.out.disconnect(); }, 400);
  }
}


// ---------- Sampler: recorded notes, pitched to fill the gaps, through a filter and reverb ----------
const sampleCache = {};
const nameToMidi = n => { const m = n.match(/^([A-G])(s|b)?(\d)$/);
  return 12 * (+m[3] + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + ({ s: 1, b: -1 }[m[2]] || 0); };
function loadSet(name) {
  if (sampleCache[name]) return sampleCache[name];
  const set = SAMPLE_SETS[name], notes = set.notes.split(' ');
  let done = 0;
  const show = () => {
    if (cur === 'sampler' && V.instrument === name)
      $('brandSub').textContent = done < notes.length ? `Loading ${name}… ${done}/${notes.length}` : PROFILES.sampler.sub;
  };
  show();
  return sampleCache[name] = Promise.all(notes.map(n => fetch(set.base + n + '.mp3')
      .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(b => ctx.decodeAudioData(b))
      .then(buf => ({ midi: nameToMidi(n), buf }))
      .catch(() => null)
      .finally(() => { done++; show(); })))
    .then(list => {
      list = list.filter(Boolean);
      if (!list.length) {
        delete sampleCache[name];   // let a later try load it again
        if (cur === 'sampler' && V.instrument === name)
          $('brandSub').textContent = `Couldn't load ${name} — no internet connection? Pick it again to retry.`;
      }
      return list;
    });
}
function impulse(sec) {
  const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
  return b;
}
class Sampler {
  constructor() {
    this.out = gainN(vol()); this.out.connect(master);
    this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass';
    this.dry = gainN(1); this.wet = gainN(0); this.conv = ctx.createConvolver();
    this.filter.connect(this.dry).connect(this.out);
    this.filter.connect(this.conv).connect(this.wet).connect(this.out);
    this.voices = new Map(); this.held = new Set(); this.pedal = false;
    this.samples = null; this.loading = null; this.revSize = null;
    this.update();
  }
  update() {
    const p = V;
    put(this.out.gain, vol());
    put(this.filter.frequency, cutoffHz(p.cutoff)); put(this.filter.Q, resQ(p.res));
    put(this.wet.gain, p.revMix / 100 * 0.9); put(this.dry.gain, 1 - p.revMix / 100 * 0.4);
    if (this.revSize !== p.revSize) {
      this.revSize = p.revSize;
      clearTimeout(this.revTimer);   // rebuilding the reverb is heavy: wait until the knob settles
      this.revTimer = setTimeout(() => { this.conv.buffer = impulse(0.4 + this.revSize / 100 * 5.6); }, this.conv.buffer ? 150 : 0);
    }
    if (this.loading !== p.instrument || (this.samples && !this.samples.length)) {
      const name = this.loading = p.instrument; this.samples = null;
      loadSet(name).then(s => { if (this.loading === name) this.samples = s; });
    }
  }
  noteOn(note, vel) {
    if (!this.samples?.length) return;
    const t = ctx.currentTime, p = V;
    if (this.voices.has(note)) this.stop(note, t, true);
    // Play the nearest recorded note, shifted to the right pitch.
    const target = note + p.transpose;
    let best = this.samples[0];
    for (const s of this.samples) if (Math.abs(s.midi - target) < Math.abs(best.midi - target)) best = s;
    const src = ctx.createBufferSource(); src.buffer = best.buf;
    src.detune.value = (target - best.midi) * 100 + p.fine;
    const g = gainN(0), level = 1.8 * (SAMPLE_SETS[p.instrument].gain || 1) * ((1 - p.velSens / 100) + p.velSens / 100 * vel), A = Math.max(atkTime(p.attack), 0.002);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + A);
    g.gain.setTargetAtTime(level * p.sustain / 100, t + A, decTime(p.decay) / 3);
    src.connect(g).connect(this.filter); src.start(t);
    src.onended = () => g.disconnect();
    this.voices.set(note, { src, g }); this.held.delete(note);
  }
  noteOff(note) {
    if (!this.voices.has(note)) return;
    if (this.pedal) this.held.add(note); else this.stop(note, ctx.currentTime, false);
  }
  stop(note, t, fast) {
    const v = this.voices.get(note); if (!v) return;
    this.voices.delete(note);
    const r = fast ? 0.02 : decTime(V.release);
    v.g.gain.cancelAndHoldAtTime(t); v.g.gain.setTargetAtTime(0, t, r / 4);
    v.src.stop(t + r * 1.5 + 0.05);
  }
  setPedal(on) {
    this.pedal = on;
    if (!on) { for (const n of this.held) this.stop(n, ctx.currentTime, false); this.held.clear(); }
  }
  allOff() { this.setPedal(false); for (const n of [...this.voices.keys()]) this.noteOff(n); }
  dispose() {
    const t = ctx.currentTime;
    for (const n of [...this.voices.keys()]) this.stop(n, t, true);
    put(this.out.gain, 0);
    setTimeout(() => this.out.disconnect(), 400);
  }
}

// ============================================================
// State: current profile, values per profile, saved between visits
// ============================================================
let cur = 'chorus', V, engine = null, octave = 4, scopeColor = '#ffb347';
const values = {};
const saved = (() => { try { return JSON.parse(localStorage.getItem('tinysynth') || '{}'); } catch { return {}; } })();
for (const [id, prof] of Object.entries(PROFILES)) {
  const params = prof.sections.flatMap(s => s.params);
  prof.defaults = Object.fromEntries(params.map(p => [p.id, p.value]));
  values[id] = { ...prof.defaults };
  for (const p of params) {
    const v = saved.values?.[id]?.[p.id];
    if (v === undefined) continue;
    if (p.kind === 'choice' && !p.options.includes(v)) continue;
    values[id][p.id] = v;
  }
}
if (saved.cur in PROFILES) cur = saved.cur;
if (saved.octave >= 1 && saved.octave <= 7) octave = saved.octave;
V = values[cur];
let saveTimer;
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { localStorage.setItem('tinysynth', JSON.stringify({ cur, octave, values })); } catch {} }, 300); };

function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  ctx = new AudioContext({ latencyHint: 'interactive' });
  master = gainN(0.9);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 4;
  analyser = ctx.createAnalyser(); analyser.fftSize = 2048;
  master.connect(comp).connect(analyser).connect(ctx.destination);
  engine = PROFILES[cur].engine();
  $('status').textContent = 'Audio running.' + midiStatus;
  if (typeof drawScope === 'function') drawScope();
}


// ============================================================
// Shared between the pages: parameters, presets, switching synths
// Each page supplies its own controls: render(), buildPanel(), buildKeys(), setKey(n, on)
// and fills `renders` with one redraw function per parameter.
// ============================================================
const renders = {};
const norm = p => (V[p.id] - p.min) / (p.max - p.min);
const fmtv = p => p.fmt ? p.fmt(V[p.id]) : Math.round(V[p.id]);
const clampStep = (p, v) => { v = Math.min(p.max, Math.max(p.min, v)); return p.step ? Math.round(v / p.step) * p.step : v; };

function setParam(id, v) {
  if (V[id] === v) return;
  V[id] = v; renders[id]?.(); engine?.update(id); save();
}
function applyPreset(name) {
  const prof = PROFILES[cur];
  Object.assign(V, prof.defaults, prof.presets[name]); buildPanel(); engine?.update('*'); save();
}
function switchTo(id) {
  if (id === cur) return;
  engine?.dispose(); engine = null;
  for (const n of down) setKey(n, false);
  down.clear(); held.clear();
  cur = id; V = values[id]; save();
  render();
  if (ctx) engine = PROFILES[cur].engine();
}

// ============================================================
// Notes in: computer keyboard, on-screen keys, MIDI
// ============================================================
const down = new Set();
function noteOn(n, vel = 1) { ensureAudio(); engine.noteOn(n, vel); down.add(n); setKey(n, true); }
function noteOff(n) { if (!engine) return; engine.noteOff(n); down.delete(n); setKey(n, false); }

const keyMap = { KeyA:0, KeyW:1, KeyS:2, KeyE:3, KeyD:4, KeyF:5, KeyT:6, KeyG:7, KeyY:8, KeyH:9, KeyU:10, KeyJ:11,
                 KeyK:12, KeyO:13, KeyL:14, KeyP:15, Semicolon:16 };
const held = new Map(); // key code -> note it started
const baseNote = () => 12 * (octave + 1); // octave 4 -> MIDI 60 (middle C)

window.addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey) return;
  if (e.code === 'KeyZ' || e.code === 'KeyX') {
    octave = Math.max(1, Math.min(7, octave + (e.code === 'KeyX' ? 1 : -1)));
    buildKeys(); save(); e.preventDefault();
    return;
  }
  if (e.code === 'Space') { engine?.setPedal?.(true); e.preventDefault(); return; }
  if (e.code in keyMap) {
    const n = baseNote() + keyMap[e.code];
    held.set(e.code, n);
    noteOn(n);
    e.preventDefault();
  }
});
window.addEventListener('keyup', e => {
  if (e.code === 'Space') engine?.setPedal?.(false);
  if (held.has(e.code)) { noteOff(held.get(e.code)); held.delete(e.code); }
});
window.addEventListener('blur', () => { for (const n of [...down]) noteOff(n); held.clear(); });


// MIDI (if a keyboard is plugged in)
let midiStatus = '';
if (navigator.requestMIDIAccess) {
  navigator.requestMIDIAccess().then(access => {
    const hook = () => {
      const names = [];
      for (const input of access.inputs.values()) { input.onmidimessage = onMidi; names.push(input.name); }
      midiStatus = names.length ? ' MIDI: ' + names.join(', ') : ' No MIDI devices.';
      $('status').textContent = (ctx ? 'Audio running.' : 'Click anywhere or press a key to start audio.') + midiStatus;
    };
    access.onstatechange = hook;
    hook();
  }).catch(() => {});
}
function onMidi(e) {
  const [st, d1, d2] = e.data, cmd = st & 0xf0;
  if (cmd === 0x90 && d2 > 0) noteOn(d1, d2 / 127);
  else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) noteOff(d1);
  else if (cmd === 0xb0 && d1 === 64) engine?.setPedal?.(d2 >= 64);   // sustain pedal
}


document.addEventListener('pointerdown', ensureAudio, { once: true });
