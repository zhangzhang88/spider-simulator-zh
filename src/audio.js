import {Matrix4, Vector3} from 'three'
// All sound is synthesised. Nothing plays until the player turns it on.
// `flies` are the ones that may be heard, `ear` is where the listener is and which way is right.
export const heard = {flies: [], ear: new Matrix4()}
export function createAudio() {
  let ctx, master, music, noise, voices = [], fade, on = true, beat = 0, timer
  const now = () => ctx.currentTime
  function boot() {
    ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; master.connect(lim).connect(ctx.destination)
    const len = ctx.sampleRate * 2; noise = ctx.createBuffer(1, len, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    // A small bright room.
    const ir = ctx.createBuffer(2, ctx.sampleRate * .9, ctx.sampleRate); for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, 3.4) }
    const verb = ctx.createConvolver(); verb.buffer = ir; const wet = ctx.createGain(); wet.gain.value = .22; verb.connect(wet).connect(master)
    music = ctx.createGain(); music.gain.value = .5; music.connect(master); music.connect(verb); master.verb = verb
    voices = Array.from({length: 4}, voice)
    schedule(); document.addEventListener('visibilitychange', rest)
  }
  // Out of sight it is silent, and the sound card may sleep. This also wakes it after a phone call, which stops it for good on a phone.
  function rest() { if (on && !document.hidden) ctx.resume(); else ctx.suspend() }
  // A fly hums with its wings, about 200 beats a second, so one that sits makes no sound at all.
  function voice() {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), side = ctx.createStereoPanner()
    o.type = o2.type = 'sawtooth'; f.type = 'bandpass'; f.Q.value = .8; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g).connect(side).connect(master); side.connect(master.verb); o.start(); o2.start()
    return {o, o2, f, g, side, fly: null, loud: 0}
  }
  const way = new Vector3(), right = new Vector3(), loudness = f => f.alive ? f.spread * f.spread / (1 + (way.setFromMatrixPosition(heard.ear).distanceTo(f.pos) / .15) ** 1.5) : 0
  function hum(play) {
    for (const v of voices) if (!(v.loud = play && v.fly ? loudness(v.fly) : 0)) v.fly = null
    if (play) for (const f of heard.flies) {
      const loud = loudness(f); if (loud < .002 || voices.some(v => v.fly === f)) continue
      const v = voices.reduce((p, q) => q.loud < p.loud ? q : p); if (v.loud < loud * .5) { v.fly = f; v.loud = loud } // a voice changes hands only for one twice as loud, or two alike would keep swapping it
    }
    for (const {o, o2, f, g, side, fly, loud} of voices) {
      g.gain.setTargetAtTime(loud * .13, now(), .04); if (!fly) continue
      const d = way.setFromMatrixPosition(heard.ear).subVectors(fly.pos, way).length() || 1, pitch = 196 + 26 * Math.abs(Math.sin(fly.phase)) + 12 * fly.spread
      o.frequency.setTargetAtTime(pitch, now(), .06); o2.frequency.setTargetAtTime(pitch * 1.034, now(), .06); f.frequency.setTargetAtTime(560 + 640 / (1 + d / .15), now(), .06)
      side.pan.setTargetAtTime(way.dot(right.setFromMatrixColumn(heard.ear, 0)) / d * .85, now(), .04)
    }
  }
  function env(g, a, peak, d, t = now()) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d) }
  function hiss({f0, f1 = f0, d, v, q = 1, type = 'bandpass', a = .002, t = now()}) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); env(g, a, v, d, t); s.connect(f).connect(g).connect(master); g.connect(master.verb); s.start(t, Math.random()); s.stop(t + d + .1) }
  function tone({f, f1 = f, d, v, type = 'sine', a = .002, t = now(), out = master}) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); env(g, a, v, d, t); o.connect(g).connect(out); if (out === master) g.connect(master.verb); o.start(t); o.stop(t + d + .1) }
  const hz = n => 440 * Math.pow(2, (n - 69) / 12)
  function pluck(n, t, v) { tone({f: hz(n), d: .34, v, type: 'triangle', t, out: music}); tone({f: hz(n) * 2, d: .12, v: v * .35, t, out: music}) }
  // Tiptoe pizzicato, sixteen bars that never quite settle.
  const bass = [45, 52, 45, 52, 41, 48, 41, 48, 43, 50, 43, 50, 40, 47, 44, 47], tune = [69, 0, 72, 0, 76, 75, 76, 0, 65, 0, 69, 0, 72, 71, 72, 0, 67, 0, 71, 0, 74, 73, 74, 77, 76, 0, 75, 76, 68, 0, 71, 0]
  let next = 0, energy = 0
  function schedule() { clearInterval(timer); next = now() + .1; timer = setInterval(() => { if (!on) { next = now() + .1; return } while (next < now() + .2) { const i = beat % 32; if (i % 2 === 0) pluck(bass[i / 2], next, .16); const n = tune[i]; if (n && (energy > .1 || i % 8 < 4)) pluck(n + (beat % 64 > 31 ? 12 : 0), next, .075 + energy * .05); if (energy > .5 && i % 2) hiss({f0: 7000, d: .03, v: .02, t: next}); next += .19 - energy * .035; beat++ } }, 60) }
  const sounds = {
    step: v => hiss({f0: 2600 + Math.random() * 2600, d: .014, v: .035 * v, q: 3}),
    jump: () => { hiss({f0: 500, f1: 1900, d: .13, v: .16, a: .01}); tone({f: 210, f1: 480, d: .1, v: .1, type: 'triangle'}) },
    thwip: () => { hiss({f0: 6500, f1: 1100, d: .13, v: .34, q: 2.2}); tone({f: 1500, f1: 260, d: .11, v: .1, type: 'sawtooth'}) },
    land: v => { tone({f: 150, f1: 70, d: .09, v: .22 * v}); hiss({f0: 900, d: .05, v: .1 * v}) },
    snap: k => { hiss({f0: 3200, d: .04, v: .3, q: 1.4}); hiss({f0: 1500, d: .05, v: .22, t: now() + .045}); const scale = [0, 2, 4, 7, 9, 12, 14, 16]; tone({f: hz(76 + scale[Math.min(7, k - 1)]), d: .5, v: .15}); tone({f: hz(83 + scale[Math.min(7, k - 1)]), d: .4, v: .08, t: now() + .06}) },
    warn: () => { hiss({f0: 260, f1: 620, d: .9, v: .2, a: .4}) }, lock: () => tone({f: 880, f1: 860, d: .16, v: .14, type: 'square'}), swing: () => hiss({f0: 500, f1: 3200, d: .09, v: .55, a: .02}),
    slam: () => { hiss({f0: 2400, f1: 300, d: .16, v: .95, q: .4}); tone({f: 120, f1: 38, d: .32, v: .85}); for (let i = 0; i < 7; i++) tone({f: 1700 + Math.random() * 3600, d: .2 + Math.random() * .35, v: .035, t: now() + .02 + Math.random() * .14}) },
    squash: () => { hiss({f0: 700, f1: 180, d: .2, v: .5, q: .7}); tone({f: 260, f1: 55, d: .5, v: .24, type: 'sawtooth'}) },
    alarm: () => { for (let i = 0; i < 34; i++) { const t = now() + i * .052; tone({f: 2350, d: .06, v: .13, t}); tone({f: 2910, d: .05, v: .1, t: t + .02}) } },
    note: () => { [72, 76, 81].forEach((n, i) => tone({f: hz(n), d: .4, v: .1, type: 'triangle', t: now() + i * .07})) },
    tick: () => { hiss({f0: 4200, d: .012, v: .22, q: 6}) }, go: () => { tone({f: hz(76), d: .3, v: .13}); tone({f: hz(81), d: .5, v: .13, t: now() + .09}) }
  }
  return {
    get on() { return on },
    start() { if (!on) return; if (!ctx) boot(); ctx.resume(); master.gain.setTargetAtTime(.85, now(), .06) },
    toggle() { on = !on; if (on && !ctx) boot(); if (on) ctx.resume(); if (ctx) master.gain.setTargetAtTime(on ? .85 : 0, now(), .06); clearTimeout(fade); if (!on) fade = setTimeout(rest, 500); return on },
    play(name, ...a) { if (on && ctx.state === 'running') sounds[name](...a) },
// `fly` is how far the nearest one is. In the menu there is none, and when the game is paused all is quiet.
    update({fly = 9, level = 0}) { if (!on) return; energy += (level - energy) * .02; hum(fly < 2) }
  }
}
