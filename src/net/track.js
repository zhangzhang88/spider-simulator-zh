// Where another spider is, from the few snapshots a second that arrive. Each carries the moment it was taken,
// so the other spider is shown a little in the past, always between two places it really was at. How little is
// measured: as long as one snapshot has to last until the next one comes in.
const MODES = ['ground', 'push', 'air', 'reel'], WRAP = 1e7, KEEP = 16
export const LAG = {least: 90, most: 450}, JUMP = .25 // ms; m, further than anything moves between two snapshots
export const STATE = 16 // numbers a player sends
const {round, abs, hypot, max, min} = Math, clamp = (v, a, b) => max(a, min(b, v))

export function pack({t, at, q, mode, flight, crouch, ready, here, waiting, flat, away, over, score, run, caught, colour}) {
  const flags = MODES.indexOf(mode) | here << 2 | waiting << 3 | flat << 4 | away << 5 | over << 6
  return [((round(t) % WRAP) + WRAP) % WRAP, ...at.map(v => round(v * 1e5)), ...q.map(v => round(v * 1000)), flags, round(clamp(flight, 0, 2) * 100), round(crouch * 100), round(ready * 100), score, run, caught, colour]
}
export function unpack(a, now) {
  if (!Array.isArray(a) || a.length !== STATE || !a.every(Number.isFinite)) return null
  const [stamp, x, y, z, qx, qy, qz, qw, flags, flight, crouch, ready, score, run, caught, colour] = a, size = hypot(qx, qy, qz, qw)
  if (abs(x) > 4e5 || abs(y) > 4e5 || abs(z) > 4e5 || size < 100) return null
  return {t: stamp + round((now - stamp) / WRAP) * WRAP, at: [x / 1e5, y / 1e5, z / 1e5], q: [qx / size, qy / size, qz / size, qw / size], mode: MODES[flags & 3],
    here: !!(flags & 4), waiting: !!(flags & 8), flat: !!(flags & 16), away: !!(flags & 32), over: !!(flags & 64),
    flight: clamp(flight / 100, 0, 2), crouch: clamp(crouch / 100, 0, 1), ready: clamp(ready / 100, 0, 1), score: max(0, round(score)), run: max(0, round(run)), caught: max(0, round(caught)), colour: clamp(round(colour), 0, 6)}
}
// The short way round between two orientations, straight and then set to length. Fine for steps this small.
export function between(a, b, k) { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = a.map((v, i) => v + (b[i] * s - v) * k), l = hypot(...q) || 1; return q.map(v => v / l) }

export function createTrack() {
  const list = []; let lag = 160
  return {list, get lag() { return lag }, get newest() { return list.at(-1) },
    push(p, now) {
      const last = list.at(-1); if (last && p.t <= last.t) return
      if (last) { const need = clamp(now - last.t + 8, LAG.least, LAG.most); lag = need > lag ? need : lag + (need - lag) * .04 }
      list.push(p); if (list.length > KEEP) list.shift()
    },
    // The pose at this moment. `speed` in m/s and `vel` come from the two snapshots around it.
    at(now) {
      const last = list.at(-1); if (!last) return null
      const t = now - lag; let i = list.length - 1; while (i > 0 && list[i - 1].t > t) i--
      const b = list[i], a = list[i - 1]; if (!a || t >= b.t) return {...b, vel: [0, 0, 0], speed: 0, cut: false}
      const far = hypot(b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]), span = (b.t - a.t) / 1000
      if (far > JUMP || !a.here) return {...b, vel: [0, 0, 0], speed: 0, cut: true}
      const k = clamp((t - a.t) / (b.t - a.t), 0, 1), vel = b.at.map((v, n) => (v - a.at[n]) / span), mix = n => a[n] + (b[n] - a[n]) * k
      return {...a, at: a.at.map((v, n) => v + (b.at[n] - v) * k), q: between(a.q, b.q, k), flight: a.mode === b.mode ? max(a.flight, mix('flight')) : a.flight, crouch: mix('crouch'), ready: mix('ready'), score: b.score, caught: b.caught, run: b.run, vel, speed: far / span, cut: false}
    }}
}
