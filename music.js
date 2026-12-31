// Background music, played live with Web Audio (no sound files).
// Jingle Bells (1857), Deck the Halls and Auld Lang Syne are in the public domain; every other tune was written for Luxora.
(function () {
  const N = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  const midi = s => N[s[0]] + (s[1] === '#' ? 1 : s[1] === '-' ? -1 : 0) + 12 * (+s.slice(-1) + 1);
  // "g4:1.5" = note and beats (1 when left out), r = rest
  const tune = s => s.trim().split(/[\s|]+/).map(x => { const [n, l] = x.split(':'); return [n === 'r' ? 0 : midi(n), l ? +l : 1]; });
  const CH = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], M: [0, 4, 7, 11], m7: [0, 3, 7, 10], 5: [0, 7, 12] };
  const chord = s => { const m = /^([A-G])([#-]?)(.*)$/.exec(s); return { r: midi(m[1].toLowerCase() + m[2] + '3'), t: CH[m[3]] }; };
  // bpm, beats in a bar, chords (cb = beats each), melody, its sound, and the backing
  const T = {
    casino: { bpm: 126, sw: 1, cb: 4, ch: 'CM Am7 Dm7 G7 Em7 A7 Dm7 G7 FM F#m7 Em7 A7 Dm7 G7 CM G7', lead: 'vib', back: 'jazz',
      m: 'r e5:.5 g5:.5 b5 g5:.5 e5:.5 | c5:1.5 a4:.5 r:2 | r d5:.5 f5:.5 a5 f5:.5 d5:.5 | b4:1.5 g4:.5 r:2 | r g5 e5:.5 d5:.5 b4 | c#5:1.5 e5:.5 g5 e5 | f5:.5 e5:.5 d5 a4:2 | r b4:.5 d5:.5 f5 d5 | e5:1.5 c5:.5 a4 c5 | r e5:.5 c#5:.5 a4:2 | r b4:.5 d5:.5 g5 e5 | c#5 e5 a5:2 | f5:.5 a5:.5 f5 d5:2 | b4:.5 d5:.5 g5 f5 d5 | e5:3 r | r:4' },
    xmas: { bpm: 168, cb: 4, ch: 'G G G G C G A7 D7 G G G G C G D7 G F C7 F C7 F F C7 F C7 F C7 C7 F F B- F', lead: 'bell', back: 'sleigh',
      m: 'b4 b4 b4:2 | b4 b4 b4:2 | b4 d5 g4:1.5 a4:.5 | b4:4 | c5 c5 c5:1.5 c5:.5 | c5 b4 b4 b4:.5 b4:.5 | b4 a4 a4 b4 | a4:2 d5:2 | b4 b4 b4:2 | b4 b4 b4:2 | b4 d5 g4:1.5 a4:.5 | b4:4 | c5 c5 c5:1.5 c5:.5 | c5 b4 b4 b4:.5 b4:.5 | d5 d5 c5 a4 | g4:4 ' +
        '| c5:1.5 b-4:.5 a4 g4 | f4 g4 a4 f4 | g4:.5 a4:.5 b-4:.5 g4:.5 a4:1.5 g4:.5 | f4 e4 f4:2 | c5:1.5 b-4:.5 a4 g4 | f4 g4 a4 f4 | g4:.5 a4:.5 b-4:.5 g4:.5 a4:1.5 g4:.5 | f4 e4 f4:2 | g4:1.5 a4:.5 b-4 g4 | a4:1.5 b-4:.5 c5 g4 | a4:.5 b4:.5 c5 d5:.5 e5:.5 f5 | e5 d5 c5:2 | c5:1.5 b-4:.5 a4 g4 | f4 g4 a4 f4 | d5:.5 d5:.5 d5:.5 d5:.5 c5:1.5 b-4:.5 | a4 g4 f4:2' },
    ny: { bpm: 112, cb: 4, ch: 'F C7 F B- F C7 Dm F F C7 F B- F C7 Dm F', lead: 'vib', back: 'pop',
      m: 'f4:1.5 e4:.5 f4 a4 | g4:1.5 f4:.5 g4 a4 | f4:1.5 f4:.5 a4 c5 | d5:3 d5 | c5:1.5 a4:.5 a4 f4 | g4:1.5 f4:.5 g4 a4 | f4:1.5 d4:.5 d4 c4 | f4:3 d5 | c5:1.5 a4:.5 a4 f4 | g4:1.5 f4:.5 g4 d5 | c5:1.5 a4:.5 a4 c5 | d5:3 d5 | c5:1.5 a4:.5 a4 f4 | g4:1.5 f4:.5 g4 a4 | f4:1.5 d4:.5 d4 c4 | f4:3 c4' },
    cny: { bpm: 138, cb: 4, ch: 'C5 C5 A5 G5 C5 F5 G5 C5', lead: 'pluck', back: 'lion',
      m: 'g5 g5:.5 a5:.5 g5 e5 | c5:.5 d5:.5 e5 g5:2 | a5 a5:.5 g5:.5 e5 a5 | g5:3 r | c6 a5:.5 g5:.5 a5 g5 | f5:.5 g5:.5 a5 c6 a5 | g5:.5 e5:.5 d5 e5:.5 g5:.5 d5 | c5:3 r' },
    raya: { bpm: 108, cb: 4, ch: 'Dm Dm Gm Dm B- C Gm Dm', lead: 'reed', back: 'joget',
      m: 'd5:1.5 e5:.5 f5 a5 | g5:.5 f5:.5 e5 d5:2 | b-5:1.5 a5:.5 g5 f5 | a5:3 r | d5:.5 f5:.5 b-5 a5 g5 | g5:.5 a5:.5 g5 e5 c5 | d5:.5 e5:.5 f5:.5 g5:.5 f5 e5 | d5:3 r' },
    wesak: { bpm: 60, cb: 4, ch: 'D5 G D5 A5 G D5 Em D5', lead: 'flute', back: 'calm',
      m: 'a4:3 b4 | d5:4 | f#5:2 e5 d5 | e5:4 | d5:2 b4 d5 | a4:4 | b4:2 a4 e4 | d4:4' },
    duanwu: { bpm: 120, cb: 4, ch: 'G5 G5 E5 D5 G5 C5 D5 G5', lead: 'flute', back: 'boat',
      m: 'd5 e5:.5 g5:.5 e5 d5 | b4:.5 d5:.5 e5 d5:2 | e5 g5:.5 a5:.5 b5 g5 | a5:3 r | b5 a5:.5 g5:.5 e5 g5 | e5:.5 g5:.5 a5 g5 e5 | d5:.5 e5:.5 d5 b4 a4 | g4:3 r' },
    deepa: { bpm: 116, cb: 8, ch: 'C5 C5 C5 C5', lead: 'reed', back: 'tabla',
      m: 'c5:.5 e5:.5 g5 a5:.5 g5:.5 e5 | g5:.5 a5:.5 c6 a5:2 | c6:.5 a5:.5 g5 e5:.5 g5:.5 e5 | d5:.5 e5:.5 d5 c5:2 | e5:.5 g5:.5 a5:.5 c6:.5 d6 c6 | a5:.5 c6:.5 a5 g5:2 | a5:.5 g5:.5 e5 g5:.5 e5:.5 d5 | c5:3 r' },
    dongzhi: { bpm: 84, cb: 4, ch: 'F C Dm B- F C B- F', lead: 'bell', back: 'soft',
      m: 'c5 d5 f5:2 | g5 f5:.5 d5:.5 c5:2 | a5 g5 f5 d5 | f5:3 r | a5 c6 a5:2 | g5 a5:.5 g5:.5 e5:2 | d5 f5 g5 f5 | f5:3 r' }
  };
  // everything a track plays, in beats
  function score(k) {
    const t = T[k], ev = [], add = (b, f, ...a) => ev.push([b, f, a]), ch = t.ch.split(' ').map(chord), len = ch.length * t.cb; let b = 0;
    const sw = x => t.sw && Math.abs(x % 1 - .5) < .01 ? x + .16 : x;
    tune(t.m).forEach(([m, l]) => { if (m) add(sw(b), t.lead, m, l); b += l; });
    if (Math.abs(b - len) > .01) console.warn('music', k, b, len);
    for (let q = 0; q < len; q++) {
      const c = ch[Math.floor(q / t.cb)], p = q % t.cb, bar = q % 4, w = c.t, up = (i, o = 12) => c.r + w[i % w.length] + o;
      switch (t.back) {
        case 'jazz': add(q, 'bass', [c.r - 12, c.r - 12 + w[1], c.r - 12 + w[2], c.r - 12 + (w[3] || 9)][p], .9); add(q, 'hat', bar % 2 ? .11 : .07); if (bar % 2) add(q + .66, 'hat', .05); if (bar === 1) w.forEach((_, i) => add(q + .66, 'keys', up(i), .4)); if (bar === 3 && q % 8 === 7) add(q + .66, 'brush', .1); break;
        case 'sleigh': add(q, 'jingle', .1); add(q + .5, 'jingle', .05); bar % 2 ? w.forEach((_, i) => i < 3 && add(q, 'keys', up(i), .35)) : add(q, 'bass', c.r - 12 + (bar ? w[2] : 0), .8); break;
        case 'pop': bar % 2 ? add(q, 'brush', .14) : add(q, 'kick', .45); add(q, 'hat', .05); add(q + .5, 'hat', .08); if (!(bar % 2)) add(q, 'bass', c.r - 12, 1.6); add(q, 'keys', up(q), .4); add(q + .5, 'keys', up(q + 1), .4); break;
        case 'lion': if (q % 8 === 0) add(q, 'gong', .2); add(q, 'drum', bar === 0 || bar === 2 ? 58 : 66, .4); if (bar === 1) add(q + .5, 'drum', 66, .28); if (bar === 3) { add(q + .25, 'drum', 66, .2); add(q + .5, 'drum', 66, .28); } if (bar % 2) add(q, 'cym', .09); if (!(bar % 2)) add(q, 'bass', c.r - 12, 1.2); break;
        case 'joget': add(q, 'drum', bar === 0 ? 50 : 62, bar === 0 ? .42 : .26); if (bar === 1 || bar === 3) { add(q + .33, 'drum', 70, .2); add(q + .66, 'drum', 70, .22); } add(q, 'shake', .06); add(q + .5, 'shake', .04); if (!(bar % 2)) add(q, 'bass', c.r - 12 + (bar ? w[2] : 0), 1.4); add(q + .5, 'keys', up(q), .35); break;
        case 'calm': if (p === 0) w.forEach((_, i) => add(q, 'pad', up(i, 0), 4.4)); if (q % 8 === 0) add(q, 'bowl', 62); if (bar === 2) add(q, 'keys', up(q), 1.4); break;
        case 'boat': add(q, 'drum', bar === 0 ? 44 : 52, bar === 0 ? .5 : .3); if (bar === 3) add(q + .5, 'drum', 52, .3); add(q, 'keys', up(q), .3); add(q + .5, 'keys', up(q + 1), .3); if (!(bar % 2)) add(q, 'bass', c.r - 12, 1.2); break;
        case 'tabla': if (p % 4 === 0) add(q, 'drone', c.r - 12, 4.2); add(q, 'drum', bar === 0 ? 45 : 74, bar === 0 ? .42 : .22); if (bar !== 2) add(q + .5, 'drum', bar === 3 ? 48 : 74, .24); if (bar === 1) add(q + .75, 'drum', 76, .16); add(q + .5, 'jingle', .05); break;
        case 'soft': if (p === 0) add(q, 'bass', c.r - 12, 3.4); add(q, 'keys', up(q), .8); add(q + .5, 'keys', up(q + 2), .8); break;
      }
    }
    return { ev: ev.sort((x, y) => x[0] - y[0]), len, spb: 60 / t.bpm };
  }
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function kit(ac, out) {
    let nz = null;
    const osc = (type, f, t, len, vol, att = .008, f2, cut) => {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len * .6);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + len);
      if (cut) { const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = cut; o.connect(l); l.connect(g); } else o.connect(g);
      g.connect(out); o.start(t); o.stop(t + len + .02); return o;
    };
    const hold = (type, f, t, len, vol, att, cut, vib) => { // even tone, soft ends
      const o = ac.createOscillator(), g = ac.createGain(), l = ac.createBiquadFilter(); o.type = type; o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = cut;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.setValueAtTime(vol, t + Math.max(att, len - .08)); g.gain.linearRampToValueAtTime(0, t + Math.max(att, len - .08) + .12);
      if (vib) { const v = ac.createOscillator(), d = ac.createGain(); v.frequency.value = 5.2; d.gain.value = f * .006; v.connect(d); d.connect(o.frequency); v.start(t); v.stop(t + len + .2); }
      o.connect(l); l.connect(g); g.connect(out); o.start(t); o.stop(t + len + .2);
    };
    const noise = (t, len, vol, type, f) => {
      if (!nz) { nz = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nz; q.type = type; q.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
      s.connect(q); q.connect(g); g.connect(out); s.start(t, Math.random() * .5); s.stop(t + len + .02);
    };
    return {
      vib: (t, L, m, l) => { osc('sine', hz(m), t, Math.max(.7, l * L * 1.3), .26); osc('sine', hz(m) * 4, t, .22, .05); },
      bell: (t, L, m, l) => { osc('sine', hz(m + 12), t, Math.max(.8, l * L * 1.4), .17); osc('sine', hz(m + 12) * 2.76, t, .3, .035); osc('triangle', hz(m), t, .4, .09); },
      pluck: (t, L, m) => { osc('sawtooth', hz(m), t, .5, .15, .004, 0, 2600); osc('triangle', hz(m), t, .7, .16, .004); },
      flute: (t, L, m, l) => { hold('triangle', hz(m), t, l * L, .17, .06, 2200, 1); },
      reed: (t, L, m, l) => { hold('sawtooth', hz(m), t, l * L, .085, .04, 1700, 1); hold('square', hz(m), t, l * L, .03, .04, 1100); },
      keys: (t, L, m, l) => osc('triangle', hz(m), t, Math.max(.25, l * L), .06),
      bass: (t, L, m, l) => { osc('triangle', hz(m), t, l * L, .27, .01, 0, 700); osc('sine', hz(m), t, l * L, .16); },
      pad: (t, L, m, l) => hold('triangle', hz(m), t, l * L, .055, .9, 900), drone: (t, L, m, l) => { hold('sawtooth', hz(m), t, l * L, .035, .3, 500); hold('sawtooth', hz(m + 7), t, l * L, .025, .3, 600); },
      bowl: (t, L, m) => { osc('sine', hz(m), t, 5, .13, .02); osc('sine', hz(m) * 2.71, t, 3, .035, .02); },
      kick: (t, L, v) => osc('sine', 120, t, .2, v, .004, 45), drum: (t, L, m, v) => { osc('sine', hz(m) * 1.5, t, .22, v * .7, .004, hz(m) * .9); noise(t, .04, v * .2, 'bandpass', 1500); },
      hat: (t, L, v) => noise(t, .06, v, 'highpass', 8000), brush: (t, L, v) => noise(t, .16, v, 'bandpass', 2600), shake: (t, L, v) => noise(t, .05, v, 'bandpass', 5500), cym: (t, L, v) => noise(t, .3, v, 'highpass', 5000),
      jingle: (t, L, v) => { noise(t, .09, v, 'highpass', 9000); osc('sine', 5200, t, .1, v * .12); }, gong: (t, L, v) => { osc('sine', 150, t, 1.6, v, .01, 128); osc('sine', 237, t, 1.1, v * .5); osc('sine', 411, t, .7, v * .3); }
    };
  }
  const M = window.__mus = { tracks: Object.keys(T), score, kit };
  let ac = null, out = null, bus = null, K = null, cur = '', sc = null, i = 0, t0 = 0, timer = null, on = true, quiet = 0, tapped = false;
  try { on = localStorage.getItem('luxora-music') !== '0'; } catch (e) {}
  const want = () => T[window.__fest] ? window.__fest : 'casino';
  function begin(k) { cur = k; sc = score(k); i = 0; t0 = ac.currentTime + .15; if (bus) { const old = bus; old.gain.linearRampToValueAtTime(0, ac.currentTime + .1); setTimeout(() => old.disconnect(), 600); } bus = ac.createGain(); bus.connect(out); K = kit(ac, bus); }
  function tick() {
    if (!ac || ac.state !== 'running') return;
    if (window.__fest) { rest(); return; } // a holiday is on: stop the music, keep the picture
    if (want() !== cur) begin(want());
    if (t0 + sc.ev[i][0] * sc.spb < ac.currentTime - .3) begin(cur); // the page slept: start over instead of catching up
    for (let g = 0; g < 400; g++) { const e = sc.ev[i], t = t0 + e[0] * sc.spb; if (t > ac.currentTime + .7) break; K[e[1]](Math.max(t, ac.currentTime), sc.spb, ...e[2]); if (++i >= sc.ev.length) { i = 0; t0 += sc.len * sc.spb; } }
  }
  const level = () => { if (out) { out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(quiet ? 0 : .34, ac.currentTime, quiet ? .05 : .5); } };
  function play() {
    if (!on || !tapped || document.hidden || window.__fest) return; // holiday themes show the picture only, no holiday music
    try {
      if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); out = ac.createGain(); out.gain.value = 0; const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination); }
      if (ac.state !== 'running') ac.resume().then(tick).catch(() => {});
      if (!timer) timer = setInterval(tick, 200); level(); tick();
    } catch (e) {}
  }
  function rest() { if (timer) { clearInterval(timer); timer = null; } if (ac) { cur = ''; ac.suspend().catch(() => {}); } }
  const paint = () => { const b = document.getElementById('musBtn'); if (b) { b.querySelector('.off').style.display = on ? 'none' : ''; b.classList.toggle('mut', !on); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', LANG === 'en' ? 'Music' : '音乐'); } };
  document.addEventListener('click', () => { if (!tapped || (on && ac && ac.state !== 'running')) { tapped = true; play(); } }, true); // phones only allow sound after a tap
  document.addEventListener('visibilitychange', () => document.hidden ? rest() : play());
  document.addEventListener('DOMContentLoaded', () => {
    paint(); const b = document.getElementById('musBtn');
    if (b) b.onclick = () => { on = !on; try { localStorage.setItem('luxora-music', on ? '1' : '0'); } catch (e) {} paint(); if (on) play(); else rest(); };
    // step aside for the slot machine and the win sounds
    const S = window.__snd; if (!S) return; let back = 0; const hush = ms => { quiet = 1; level(); clearTimeout(back); if (ms) back = setTimeout(() => { quiet = 0; level(); }, ms); };
    for (const [k, ms] of [['start', 0], ['stop', 700], ['end', 1500], ['win', 5500]]) { const f = S[k]; S[k] = function () { const r = f.apply(S, arguments); hush(ms); return r; }; }
  });
  M.state = () => ({ on, cur, running: !!timer && !!ac && ac.state === 'running', quiet, i });
})();
