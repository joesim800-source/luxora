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
    vegas: { bpm: 138, sw: 1, cb: 4, ch: 'Cm7 F7 Cm7 F7 A-M G7 Cm7 G7 Fm7 B-7 E-M A-M Dm7 G7 Cm7 G7', lead: 'brass', back: 'vegas',
      m: 'r:.5 g4:.5 c5:.5 e-5:.5 g5 e-5:.5 f5:.5 | r a5:.5 g5:.5 f5 e-5 | c5:.5 e-5:.5 f5:.5 f#5:.5 g5:1.5 b-5:.5 | a5:.5 f5:.5 c5 r:2 | c6:1.5 a-5:.5 g5 e-5 | d5:.5 f5:.5 b5:.5 a-5:.5 g5:2 | e-5:.5 c5:.5 g4 c5:.5 e-5:.5 c5 | r b4:.5 d5:.5 g5:2 | a-5:1.5 g5:.5 f5 c5 | b-5:1.5 a-5:.5 f5 d5 | g5:.5 b-5:.5 g5 e-5:2 | c6 g5:.5 a-5:.5 e-5:2 | f5:.5 d5:.5 a-5 f5:.5 d5:.5 c5 | b4:.5 d5:.5 f5:.5 g5:.5 b5:2 | c6:.5 g5:.5 e-5:.5 g5:.5 c5:2 | r b4:.5 d5:.5 g5 r' },
    disco: { bpm: 122, cb: 4, ch: 'Am7 Dm7 G7 CM FM Dm7 E7 Am7', lead: 'syn', back: 'disco',
      m: 'a5:.5 r:.5 a5:.5 g5:.5 e5 c5:.5 e5:.5 | f5:.5 r:.5 f5:.5 e5:.5 d5:2 | b4:.5 d5:.5 g5 f5:.5 d5:.5 b4 | e5:1.5 d5:.5 c5 g4 | a4:.5 c5:.5 f5 e5:.5 c5:.5 a4 | d5:.5 f5:.5 a5 g5:.5 f5:.5 d5 | e5:.5 g#5:.5 b5 a5:.5 g#5:.5 e5 | a5:3 r' },
    latin: { bpm: 112, cb: 4, ch: 'Am G F E7 Am Dm E7 Am', lead: 'brass', back: 'latin',
      m: 'e5:1.5 f5:.5 e5 c5 | d5:1.5 e5:.5 d5 b4 | c5:.5 d5:.5 c5 a4:2 | g#4:.5 b4:.5 e5 d5 b4 | a4:.5 c5:.5 e5 a5:1.5 g5:.5 | f5 e5:.5 d5:.5 a5:2 | g#5:.5 f5:.5 e5 d5 b4 | a4:3 r' },
    edm: { bpm: 128, cb: 4, ch: 'Em C G D Em C Am7 B7', lead: 'syn', back: 'edm',
      m: 'e5:.5 g5:.5 b5:.5 g5:.5 e5:.5 g5:.5 b5 | c6 b5:.5 g5:.5 e5:2 | d5:.5 g5:.5 b5:.5 g5:.5 d5:.5 g5:.5 b5 | a5 f#5:.5 d5:.5 a5:2 | e5:.5 g5:.5 b5:.5 e6:.5 d6:.5 b5:.5 g5 | c6 b5:.5 g5:.5 e5:2 | a5:.5 g5:.5 e5:.5 c5:.5 a4 c5 | b4:.5 d#5:.5 f#5:.5 a5:.5 b5:2' },
    lucky: { bpm: 152, cb: 4, ch: 'C C F C G7 C D7 G7', lead: 'bell', back: 'rag',
      m: 'g4:.5 e4:.5 c4:.5 e4:.5 g4 c5 | b4:.5 c5:.5 b4:.5 g4:.5 e4:2 | a4:.5 f4:.5 c4:.5 f4:.5 a4 c5 | g4:.5 a4:.5 g4:.5 e4:.5 c4:2 | d4:.5 f4:.5 g4:.5 b4:.5 d5 b4 | c5:.5 g4:.5 e4:.5 g4:.5 c5:2 | f#4:.5 a4:.5 d5 c5:.5 a4:.5 f#4 | g4:.5 a4:.5 b4:.5 d5:.5 g4:2' },
    bossa: { bpm: 124, cb: 4, ch: 'FM Gm7 C7 FM Dm7 Gm7 C7 FM', lead: 'flute', back: 'bossa',
      m: 'a4:1.5 c5:.5 e5 c5 | d5:1.5 b-4:.5 g4:2 | b-4:.5 d5:.5 e5 d5:.5 b-4:.5 g4 | a4:3 r | f5:1.5 e5:.5 d5 a4 | b-4:.5 d5:.5 f5 d5:2 | e5 d5:.5 b-4:.5 g4 e4 | f4:3 r' },
    funk: { bpm: 106, cb: 4, ch: 'Em7 A7 Em7 A7 CM B7 Em7 Em7', lead: 'syn', back: 'funk',
      m: 'r:.5 e5:.5 g5 e5:.5 d5:.5 b4 | c#5:.5 e5:.5 r:.5 g5:.5 e5:2 | r:.5 e5:.5 g5 a5:.5 g5:.5 e5 | c#5:1.5 a4:.5 b4:2 | c5:.5 e5:.5 g5 b5 g5 | f#5:.5 d#5:.5 b4 a5:1.5 f#5:.5 | g5:.5 e5:.5 d5:.5 b4:.5 e5:2 | r:2 b4:.5 d5:.5 e5' },
    reggae: { bpm: 84, cb: 4, ch: 'C G Am F C G F C', lead: 'vib', back: 'reggae',
      m: 'e5:1.5 d5:.5 c5 g4 | b4:.5 d5:.5 d5 b4:2 | c5:1.5 e5:.5 d5:.5 c5:.5 a4 | a4:.5 c5:.5 f5 e5:.5 d5:.5 c5 | g5:1.5 e5:.5 c5 e5 | d5:.5 b4:.5 g4 d5:2 | f5:.5 e5:.5 c5 a4:.5 c5:.5 d5 | c5:3 r' },
    hiphop: { bpm: 92, cb: 4, ch: 'Am7 FM Dm7 E7 Am7 FM Dm7 E7', lead: 'pno', back: 'hiphop',
      m: 'a4 c5:.5 e5:1.5 d5:.5 c5:.5 | a4:1.5 c5:.5 f4:2 | d5 f5:.5 a5:1.5 g5 | g#4:.5 b4:.5 e5 b4:2 | e5 e5:.5 g5:1.5 e5 | c5:.5 a4:.5 f4 a4:2 | f5:.5 e5:.5 d5 a4 c5 | b4:.5 g#4:.5 e4 r:2' },
    chip: { bpm: 150, cb: 4, ch: 'C Am F G C Am F G', lead: 'chip', back: 'chip',
      m: 'c5:.5 e5:.5 g5:.5 c6:.5 g5 e5 | a4:.5 c5:.5 e5:.5 a5:.5 e5 c5 | f5:.5 a5:.5 c6 a5:.5 f5:.5 c5 | g5:.5 b5:.5 d6 b5 g5 | e5:.5 g5:.5 c6:.5 e6:.5 d6 c6 | c6:.5 a5:.5 e5 a5:2 | a5:.5 g5:.5 f5:.5 e5:.5 d5 f5 | g5 b5 d6:2' },
    rock: { bpm: 140, cb: 4, ch: 'A5 A5 D5 A5 E5 D5 A5 E5', lead: 'gtr', back: 'rock',
      m: 'a4:.5 c5:.5 d5:.5 e5:.5 a5 g5 | e5:1.5 d5:.5 c5 a4 | d5:.5 f5:.5 a5 g5:.5 f5:.5 d5 | e5:.5 c5:.5 a4 a4:2 | b4:.5 e5:.5 g5 e5:.5 d5:.5 b4 | a5:.5 g5:.5 f5 d5:2 | c5:.5 d5:.5 e5 g5 e5 | a5:1.5 g5:.5 e5:2' },
    lounge: { bpm: 78, sw: 1, cb: 4, ch: 'DM Bm7 Em7 A7 F#m7 B7 Em7 A7', lead: 'vib', back: 'jazz',
      m: 'f#5:1.5 e5:.5 d5 a4 | b4:.5 d5:.5 f#5 a5:2 | g5:1.5 f#5:.5 e5 b4 | c#5:.5 e5:.5 g5 e5:2 | a5:1.5 g#5:.5 f#5 e5 | d#5:.5 f#5:.5 a5 f#5:2 | g5:.5 e5:.5 b4 d5 c#5 | a4:.5 c#5:.5 e5 r:2' },
    bigband: { bpm: 176, sw: 1, cb: 4, ch: 'B-M G7 Cm7 F7 Dm7 G7 Cm7 F7', lead: 'brass', back: 'vegas',
      m: 'f5 d5:.5 f5:.5 r b-4 | b4:.5 d5:.5 g5 f5:2 | e-5:.5 g5:.5 b-5 g5 e-5 | c5:.5 a4:.5 c5 e-5:2 | f5:.5 a5:.5 c6 a5 f5 | g5:1.5 f5:.5 d5 b4 | c5:.5 e-5:.5 g5 b-5 g5 | f5:2 r a4' },
    agent: { bpm: 118, sw: 1, cb: 4, ch: 'Em Em C B7 Em Am B7 Em', lead: 'gtr', back: 'jazz',
      m: 'e4 g4:.5 b4:.5 a#4:2 | b4 e5:.5 d#5:.5 b4:2 | c5:.5 e5:.5 g5 f#5:.5 e5:.5 c5 | d#5:1.5 f#5:.5 b4:2 | e5:.5 g5:.5 b5 a#5:.5 b5:.5 g5 | a5:.5 e5:.5 c5 e5:2 | f#5 d#5:.5 b4:.5 a4 c5 | e4:3 r' },
    house: { bpm: 122, cb: 4, ch: 'Fm7 A-M E-M B-7 Fm7 A-M E-M B-7', lead: 'pno', back: 'edm',
      m: 'c5:.5 e-5:.5 r:.5 f5:1.5 e-5 | c5:.5 e-5:.5 g5 e-5:2 | b-4:.5 e-5:.5 g5 f5:.5 e-5:.5 b-4 | d5:.5 f5:.5 a-5 f5:2 | c6:.5 a-5:.5 r:.5 f5:1.5 g5 | e-5:.5 g5:.5 c6 a-5:2 | g5:.5 b-5:.5 g5 e-5:.5 f5:.5 g5 | f5:1.5 d5:.5 b-4:2' },
    waltz: { bpm: 160, cb: 3, ch: 'C Am Dm G7 Em Am D7 G7 C Am Dm G7 F G7 C C', lead: 'bell', back: 'waltz',
      m: 'g4 c5 e5 | a5:2 e5 | f5 e5 d5 | b4:2 g4 | g5 e5 b4 | c5:2 a4 | f#5 a5 d5 | g5:2 f5 | e5 g5 c6 | a5:2 c6 | a5 f5 d5 | b4 d5 g5 | a5:2 f5 | d5 b4 g4 | c5:2 e5 | c5:2 r' },
    orient: { bpm: 116, cb: 4, ch: 'C Am F G C Em Am G', lead: 'pluck', back: 'pop',
      m: 'g4:.5 a4:.5 c5 d5 e5 | c5:.5 d5:.5 e5 a4:2 | c5:.5 d5:.5 f5 c5 a4 | d5:1.5 e5:.5 d5:2 | g5:1.5 e5:.5 c5 g4 | b4:.5 d5:.5 e5 g5:2 | a5:.5 g5:.5 e5 c5:.5 d5:.5 e5 | d5:2 g4 r' },
    tango: { bpm: 118, cb: 4, ch: 'Dm Dm Gm A7 Dm Gm A7 Dm', lead: 'reed', back: 'tango',
      m: 'a4:.5 d5:.5 f5 e5:.5 d5:.5 a4 | f5:1.5 e5:.5 d5:2 | b-4:.5 d5:.5 g5 f5:.5 e5:.5 d5 | c#5:1.5 e5:.5 a5:2 | f5:.5 a5:.5 d6 a5 f5 | g5:.5 b-5:.5 a5:.5 g5:.5 d5:2 | e5:.5 g5:.5 c#5 e5 a4 | d5:2 d5:.5 r:1.5' },
    west: { bpm: 126, cb: 4, ch: 'G C G D7 Em C D7 G', lead: 'pluck', back: 'rag',
      m: 'd5:.5 b4:.5 g4:.5 b4:.5 d5 g5 | e5:.5 g5:.5 e5 c5:2 | b4:.5 d5:.5 g5 d5:.5 b4:.5 g4 | a4:.5 c5:.5 f#5 d5:2 | e5:.5 g5:.5 b5 g5 e5 | c5:.5 e5:.5 g5:.5 e5:.5 c5 a4 | d5:.5 f#5:.5 a5 c5 f#4 | g4:2 g5 r' },
    samba: { bpm: 132, cb: 4, ch: 'C A7 Dm7 G7 C A7 D7 G7', lead: 'brass', back: 'latin',
      m: 'e5:.5 g5:.5 r:.5 g5:.5 e5 c5 | c#5:.5 e5:.5 g5 e5:2 | f5:.5 a5:.5 r:.5 a5:.5 f5 d5 | b4:.5 d5:.5 f5 d5:2 | g5:.5 c6:.5 r:.5 g5:.5 e5 g5 | a5:.5 g5:.5 e5 c#5:2 | f#5:.5 a5:.5 c6 a5 f#5 | g5:1.5 f5:.5 d5:2' },
    piano: { bpm: 72, cb: 4, ch: 'Am7 Dm7 G7 CM FM Dm7 E7 Am7', lead: 'pno', back: 'soft',
      m: 'e5:1.5 c5:.5 a4 g4 | f4:.5 a4:.5 d5 c5:2 | b4:1.5 d5:.5 f5 d5 | e5:3 r | a5:1.5 g5:.5 e5 c5 | d5:.5 f5:.5 a5 f5:2 | g#4:.5 b4:.5 e5 d5 b4 | a4:3 r' },
    neon: { bpm: 100, cb: 4, ch: 'Am F C G Am F G Am', lead: 'syn', back: 'disco',
      m: 'a4 e5 d5:.5 c5:.5 d5 | c5:1.5 a4:.5 f4:2 | g4 e5 d5:.5 c5:.5 g4 | b4:1.5 d5:.5 g5:2 | a5:1.5 g5:.5 e5 c5 | a5 f5:.5 g5:.5 c5:2 | d5:.5 g5:.5 b5 a5 g5 | a5:3 r' },
    rush: { bpm: 160, cb: 4, ch: 'Am Am F F Dm Dm E7 E7', lead: 'syn', back: 'edm',
      m: 'a4:.5 a4:.5 c5:.5 a4:.5 e5 a4 | a4:.5 a4:.5 c5:.5 e5:.5 a5:2 | f4:.5 a4:.5 c5:.5 a4:.5 f5 c5 | f5:.5 e5:.5 c5:.5 a4:.5 c5:2 | d5:.5 d5:.5 f5:.5 d5:.5 a5 d5 | d5:.5 f5:.5 a5:.5 f5:.5 d6:2 | e5:.5 g#5:.5 b5:.5 g#5:.5 e5 b5 | b5:.5 g#5:.5 e5:.5 b4:.5 g#5:2' },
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
  // the tunes main can choose from in the back office; the server has the same list
  const LIST = ['vegas', 'casino', 'bigband', 'lucky', 'rush', 'disco', 'neon', 'edm', 'house', 'funk', 'hiphop', 'latin', 'samba', 'tango', 'bossa', 'reggae', 'rock', 'agent', 'chip', 'west', 'orient', 'waltz', 'lounge', 'piano'];
  const VOL = { funk: 1.4, tango: 1.2, agent: 1.2, west: 1.15, waltz: 1.1, bossa: .8, house: .88 }; // evens out the loudness
  // everything a track plays, in beats
  function score(k) {
    const t = T[k], ev = [], add = (b, f, ...a) => ev.push([b, f, a]), ch = t.ch.split(' ').map(chord), len = ch.length * t.cb; let b = 0;
    const sw = x => t.sw && Math.abs(x % 1 - .5) < .01 ? x + .16 : x;
    tune(t.m).forEach(([m, l]) => { if (m) { add(sw(b), t.lead, m, l); ev[ev.length - 1].lead = 1; } b += l; });
    if (Math.abs(b - len) > .01) console.warn('music', k, b, len);
    for (let q = 0; q < len; q++) {
      const c = ch[Math.floor(q / t.cb)], p = q % t.cb, bar = q % 4, w = c.t, up = (i, o = 12) => c.r + w[i % w.length] + o;
      switch (t.back) {
        case 'jazz': add(q, 'bass', [c.r - 12, c.r - 12 + w[1], c.r - 12 + w[2], c.r - 12 + (w[3] || 9)][p], .9); add(q, 'hat', bar % 2 ? .11 : .07); if (bar % 2) add(q + .66, 'hat', .05); if (bar === 1) w.forEach((_, i) => add(q + .66, 'keys', up(i), .4)); if (bar === 3 && q % 8 === 7) add(q + .66, 'brush', .1); break;
        case 'vegas': add(q, 'bass', [c.r - 12, c.r - 12 + w[1], c.r - 12 + w[2], c.r - 12 + (w[3] || 9)][p], .9); add(q, 'kick', bar % 2 ? .2 : .36); add(q, 'hat', bar % 2 ? .14 : .08); add(q + .66, 'hat', .07); if (bar % 2) add(q, 'brush', .2); if (bar === 1) w.forEach((_, i) => add(q + .66, 'stab', up(i, 0), .3)); if (bar === 3 && q % 8 > 3) w.forEach((_, i) => add(q, 'stab', up(i, 0), .3)); if (q % 16 === 0) add(q, 'cym', .12); break;
        case 'disco': add(q, 'kick', .5); add(q, 'hat', .05); add(q + .5, 'hat', .17); if (bar % 2) add(q, 'brush', .26); add(q, 'bass', c.r - 12, .45); add(q + .5, 'bass', c.r, .4); if (p === 0) w.forEach((_, i) => add(q, 'pad', up(i), 3.6)); if (bar === 1 || bar === 3) w.forEach((_, i) => add(q + .5, 'stab', up(i, 0), .2)); break;
        case 'latin': if (bar === 0) add(q, 'bass', c.r - 12, 1.3); if (bar === 1) add(q + .5, 'bass', c.r - 12 + w[2], 1.2); if (bar === 3) add(q, 'bass', c.r - 12, .8); add(q, 'shake', .1); add(q + .5, 'shake', .06); add(q + .5, 'drum', 64, .22); if (bar === 3) { add(q, 'drum', 57, .36); add(q + .5, 'drum', 57, .36); } if (bar === 1) add(q, 'drum', 70, .3);
          if ([0, 3, 6].includes(q * 2 % 8)) add(q, 'clave', .16); if (q % 4 === 1) add(q + .5, 'clave', .16); if (q % 8 === 5 || q % 8 === 6) add(q, 'clave', .16); for (const [o, n] of [[0, 0], [.5, 2]]) { add(q + o, 'keys', up(q + n), .3); add(q + o, 'keys', up(q + n, 24), .3); } break;
        case 'edm': add(q, 'kick', .62); add(q + .5, 'hat', .16); if (bar % 2) add(q, 'brush', .24); for (const o of [.25, .5, .75]) add(q + o, 'saw', c.r - 12, .2); for (let x = 0; x < 4; x++) add(q + x / 4, 'keys', up(q * 4 + x, 12 + (x === 3 ? 12 : 0)), .2); if (p === 0) w.forEach((_, i) => add(q, 'pad', up(i), 3.8)); break;
        case 'rag': if (bar % 2) { w.forEach((_, i) => i < 3 && add(q, 'keys', up(i), .35)); add(q, 'brush', .12); } else { add(q, 'bass', c.r - 12 + (bar ? w[2] : 0), .8); add(q, 'kick', .26); } add(q + .5, 'hat', .07); for (const o of [0, .5]) add(q + o, 'chime', up(q * 2 + o * 2, 24), .2); break;
        case 'bossa': if (bar === 0 || bar === 2) add(q, 'bass', c.r - 12 + (bar ? w[2] : 0), 1.3); if (bar === 1 || bar === 3) add(q + .5, 'bass', c.r - 12 + (bar === 1 ? w[2] : 0), .4); add(q, 'shake', .07); add(q + .5, 'shake', .05); if ([0, 3].includes(bar)) add(q, 'clave', .1); if (bar === 1) add(q + .5, 'clave', .1); if (bar === 0 || bar === 2) w.forEach((_, i) => add(q + (bar ? .5 : 0), 'keys', up(i), .5)); break;
        case 'funk': if (bar === 0) { add(q, 'kick', .55); add(q + .75, 'kick', .35); } if (bar === 2) add(q + .5, 'kick', .5); if (bar % 2) add(q, 'brush', .3); for (const o of [0, .25, .5, .75]) add(q + o, 'hat', o ? .05 : .1); if (bar === 0) { add(q, 'bass', c.r - 12, .4); add(q + .75, 'bass', c.r, .2); } if (bar === 1) add(q + .5, 'bass', c.r - 12 + w[2], .4); if (bar === 2) { add(q + .5, 'bass', c.r - 12, .3); add(q + .75, 'bass', c.r - 2, .2); } if (bar === 1 || bar === 3) w.forEach((_, i) => add(q + .5, 'stab', up(i, 0), .12)); break;
        case 'reggae': if (bar === 2) { add(q, 'kick', .55); add(q, 'brush', .2); } add(q, 'hat', .05); add(q + .5, 'hat', .1); w.forEach((_, i) => add(q + .5, 'stab', up(i, 0), .12)); if (bar === 0) add(q, 'bass', c.r - 12, .8); if (bar === 1) add(q, 'bass', c.r - 12 + w[1], .45); if (bar === 1) add(q + .5, 'bass', c.r - 12 + w[2], .45); if (bar === 3) add(q, 'bass', c.r - 12, .6); break;
        case 'hiphop': if (bar === 0) add(q, 'kick', .65); if (bar === 1) add(q + .75, 'kick', .45); if (bar === 2) add(q + .5, 'kick', .55); if (bar % 2) add(q, 'brush', .34); add(q, 'hat', .09); add(q + .5, 'hat', .07); if (bar === 3) { add(q + .25, 'hat', .05); add(q + .75, 'hat', .05); } if (bar === 0) add(q, 'bass', c.r - 12, 1.6); if (bar === 2) add(q + .5, 'bass', c.r - 12, 1); if (p === 0) w.forEach((_, i) => add(q, 'pad', up(i, 0), 3.6)); break;
        case 'chip': add(q, 'kick', bar % 2 ? .2 : .42); if (bar % 2) add(q, 'brush', .18); add(q + .5, 'hat', .09); for (const o of [0, .5]) add(q + o, 'blip', c.r - 12 + (o ? 12 : 0), .4); for (let x = 0; x < 4; x++) add(q + x / 4, 'blip2', up(x), .2); break;
        case 'rock': if (!(bar % 2)) add(q, 'kick', .6); if (bar === 2) add(q + .5, 'kick', .5); if (bar % 2) add(q, 'brush', .36); add(q, 'hat', .1); add(q + .5, 'hat', .08); if (q % 16 === 0) add(q, 'cym', .16); for (const o of [0, .5]) { add(q + o, 'bass', c.r - 12, .42); add(q + o, 'pow', c.r - 12, .42); } break;
        case 'waltz': if (p === 0) add(q, 'bass', c.r - 12, .9); else { w.forEach((_, i) => i < 3 && add(q, 'keys', up(i), .6)); add(q, 'brush', .06); } if (p === 0) w.forEach((_, i) => add(q, 'pad', up(i), 2.8)); break;
        case 'tango': add(q, 'bass', c.r - 12 + (bar === 2 ? w[2] : 0), .35); w.forEach((_, i) => i < 3 && add(q, 'stab', up(i, 0), .1)); add(q, 'drum', bar ? 60 : 50, bar ? .2 : .36); if (bar === 3) { add(q + .5, 'bass', c.r - 12 + w[1], .3); add(q + .5, 'brush', .18); add(q + .75, 'brush', .12); } break;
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
    let full = ev, L = len;
    if (len < 48 && LIST.includes(k)) { // a short tune: once plain, once with a bell on top, once with the tune resting for the first half
      const ld = e => e[1] === t.lead && e.lead; full = ev.concat(ev.flatMap(e => { const x = [e[0] + len, e[1], e[2]]; return ld(e) ? [x, [e[0] + len, 'chime', [e[2][0] + 12]]] : [x]; }), ev.filter(e => !ld(e) || e[0] >= len / 2).map(e => [e[0] + len * 2, e[1], e[2]])); L = len * 3;
    }
    return { ev: full.sort((x, y) => x[0] - y[0]), len: L, spb: 60 / t.bpm, vol: VOL[k] || 1 };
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
      brass: (t, L, m, l) => { hold('sawtooth', hz(m), t, l * L * .85, .085, .025, 2300, 1); hold('sawtooth', hz(m) * 1.004, t, l * L * .85, .06, .03, 1700); osc('sine', hz(m), t, l * L, .07); },
      stab: (t, L, m, l) => osc('sawtooth', hz(m), t, l * L + .08, .05, .012, 0, 1900),
      syn: (t, L, m, l) => { osc('sawtooth', hz(m), t, l * L + .1, .085, .006, 0, 3200); osc('square', hz(m) * 1.005, t, l * L + .1, .05, .006, 0, 2400); osc('sine', hz(m - 12), t, l * L, .07); },
      saw: (t, L, m, l) => osc('sawtooth', hz(m), t, l * L + .05, .26, .006, 0, 620), clave: (t, L, v) => osc('sine', 2500, t, .06, v, .002), chime: (t, L, m) => osc('sine', hz(m), t, .25, .035),
      pno: (t, L, m, l) => { osc('triangle', hz(m), t, Math.max(.6, l * L * 1.4), .2, .004); osc('sine', hz(m) * 2, t, .5, .07, .004); osc('sine', hz(m) * 3, t, .22, .025, .003); },
      chip: (t, L, m, l) => hold('square', hz(m), t, l * L * .8, .07, .004, 6000), blip: (t, L, m, l) => osc('triangle', hz(m), t, l * L, .26, .004), blip2: (t, L, m, l) => osc('square', hz(m), t, l * L, .022, .004),
      gtr: (t, L, m, l) => { osc('sawtooth', hz(m), t, l * L + .25, .13, .004, 0, 1900); osc('square', hz(m), t, l * L + .15, .05, .004, 0, 1300); }, pow: (t, L, m, l) => { osc('sawtooth', hz(m + 12), t, l * L, .07, .005, 0, 1100); osc('sawtooth', hz(m + 19), t, l * L, .055, .005, 0, 1100); },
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
  const M = window.__mus = { tracks: Object.keys(T), list: LIST, score, kit };
  let ac = null, out = null, bus = null, K = null, cur = '', sc = null, i = 0, t0 = 0, timer = null, on = true, quiet = 0, tapped = false, spin = false, trying = ''; const at = {};
  try { on = localStorage.getItem('luxora-music') !== '0'; } catch (e) {}
  const set = () => window.__music || { bg: 'vegas', spin: '', fest: true };
  const calm = () => window.__fest && !set().fest; // main can keep the music off on holidays
  const want = () => { if (trying) return trying; if (!on || calm()) return ''; const c = set(), k = spin && c.spin || c.bg; return T[k] ? k : ''; };
  function begin(k) { if (cur && !trying) at[cur] = i; cur = k; if (bus) { const old = bus; old.gain.setValueAtTime(old.gain.value, ac.currentTime); old.gain.linearRampToValueAtTime(0, ac.currentTime + .1); setTimeout(() => old.disconnect(), 900); bus = null; } if (!k) return;
    sc = score(k); i = trying ? 0 : (at[k] || 0) % sc.ev.length; t0 = ac.currentTime + .15 - sc.ev[i][0] * sc.spb; bus = ac.createGain(); bus.gain.value = sc.vol; bus.connect(out); K = kit(ac, bus); }
  function tick() {
    if (!ac || ac.state !== 'running') return;
    if (want() !== cur) begin(want());
    if (!cur) return;
    if (t0 + sc.ev[i][0] * sc.spb < ac.currentTime - .3) { at[cur] = i; const k = cur; cur = ''; begin(k); } // the page slept: go on from here instead of catching up
    for (let g = 0; g < 400; g++) { const e = sc.ev[i], t = t0 + e[0] * sc.spb; if (t > ac.currentTime + .7) break; K[e[1]](Math.max(t, ac.currentTime), sc.spb, ...e[2]); if (++i >= sc.ev.length) { i = 0; t0 += sc.len * sc.spb; } }
  }
  const muted = () => spin && window.__snd && window.__snd.muted(); // "sound off" on the machine also means no music under it
  const level = () => { if (out) { out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(trying ? .36 : muted() ? 0 : quiet ? .05 : spin ? .24 : .34, ac.currentTime, quiet || spin ? .08 : .4); } };
  function play() {
    if (!tapped || document.hidden || !(trying || on)) return;
    try {
      if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); out = ac.createGain(); out.gain.value = 0; const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination); }
      if (ac.state !== 'running') ac.resume().then(tick).catch(() => {});
      if (!timer) timer = setInterval(tick, 200); level(); tick();
    } catch (e) {}
  }
  function rest() { if (timer) { clearInterval(timer); timer = null; } if (ac) { if (cur) at[cur] = i; cur = ''; ac.suspend().catch(() => {}); } }
  // listen to one in the back office, also with the music switched off; '' ends it
  M.test = k => { const was = trying; trying = T[k] ? k : ''; if (trying) { tapped = true; cur = ''; play(); } else if (was) { cur = ''; if (on) { level(); tick(); } else rest(); } };
  M.trying = () => trying;
  const paint = () => { const b = document.getElementById('musBtn'); if (b) { b.querySelector('.off').style.display = on ? 'none' : ''; b.classList.toggle('mut', !on); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', LANG === 'en' ? 'Music' : '音乐'); } };
  document.addEventListener('click', () => { if (!tapped || (on && ac && ac.state !== 'running')) { tapped = true; play(); } }, true); // phones only allow sound after a tap
  document.addEventListener('visibilitychange', () => document.hidden ? rest() : play());
  document.addEventListener('DOMContentLoaded', () => {
    paint(); const b = document.getElementById('musBtn');
    if (b) b.onclick = () => { on = !on; try { localStorage.setItem('luxora-music', on ? '1' : '0'); } catch (e) {} paint(); if (on) play(); else rest(); };
    // the music goes on, softer, under the machine; it steps aside only for the big win
    const S = window.__snd; if (!S) return; let back = 0, low = 0;
    const wrap = (k, f) => { const o = S[k]; S[k] = function () { const r = o.apply(S, arguments); f(); return r; }; }, over = ms => { clearTimeout(back); if (spin) back = setTimeout(() => { spin = false; level(); tick(); }, ms); };
    wrap('start', () => { clearTimeout(back); spin = true; level(); tick(); }); wrap('stop', () => over(1500)); wrap('end', () => over(2200)); wrap('toggle', level);
    wrap('win', () => { quiet = 1; level(); clearTimeout(low); low = setTimeout(() => { quiet = 0; level(); }, 5200); });
  });
  M.state = () => ({ on, cur, running: !!timer && !!ac && ac.state === 'running', quiet, spin, trying, i, gain: out && out.gain.value });
})();
