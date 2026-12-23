// One breakfast table shared by a few spiders. The realtime server only passes messages on, so one of the
// players is the host: the one who has been there longest. The host owns the flies, the round clock and the
// swatter, and settles who caught what. Nothing here knows about three.js or sockets, so all of it is tested.
//
// Nothing that moves is streamed. A fly is a record: where from, where to, how high over things, when. Everybody works out the same
// flight from it, whenever they came in. Records are repeated all the time, so a lost message heals by itself.
// Times are ms on the clock of the server, which everyone reads from its snapshots. In a record they count from
// the start of the round. Places are metres, sent as tenths of a millimetre.
export const COUNT = 18, ROUND = 75_000
export const LEAD = 4000, ALONE = 1200, REST = 4000 // ms from "someone is ready" to the first fly, the same with nobody to wait for, and the least time between rounds
export const LAST = 8000 // whoever comes in this late waits for the next round
export const AHEAD = 120 // flies and swatter are announced this long before they move, so everyone sees it start at once
export const CONTEST = 150, REACH = .1, FAR = .15 // how long a catch stays open for an earlier one, how near a rival has to be for that, and how far off a claim may be
export const BEAT = 500, FLUSH = 66, SILENT = 2000, RETRY = 400, GIVE_UP = 3000, BYTES = 480
export const PUT = 0, FLY = 1, CAUGHT = 2

const {abs, floor, hypot, max, min, round, sin, sqrt, PI} = Math
const clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, k) => a + (b - a) * k
const tidy = v => round(v * 1e4) / 1e4, gap = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, FIELDS = 15, WIDE = 30_000

export function pack(i, r) { return [i, r.v, r.kind, r.t, r.dur, r.by, ...[...r.from, ...r.home].map(v => round(v * 1e4)), round(r.up[0] * 100), round(r.up[2] * 100), round((r.arch || 0) * 1000) * 2 + (r.fled ? 1 : 0)] }
export function unpack(a) {
  if (!Array.isArray(a) || a.length !== FIELDS || !a.every(v => whole(v, -1e9, 1e9))) return null
  const [i, v, kind, t, dur, by] = a, p = a.slice(6, 14), way = a[14]
  if (!whole(i, 0, COUNT - 1) || v < 1 || !whole(kind, PUT, CAUGHT) || dur < 0 || by < 0 || p.some(n => abs(n) > WIDE) || !whole(way, 0, 2001)) return null
  const x = p[6] / 100, z = p[7] / 100
  return {i, r: {v, kind, t, dur, by, from: p.slice(0, 3).map(n => n / 1e4), home: p.slice(3, 6).map(n => n / 1e4), up: [x, sqrt(max(0, 1 - x * x - z * z)), z], arch: floor(way / 2) / 1000, fled: way % 2 === 1}}
}
export const landed = (r, t) => t >= r.t + r.dur
// Where it is: the same way as in flies.js, without the wobble that is only for show.
export function spot(r, t) {
  const k = r.dur ? clamp((t - r.t) / r.dur, 0, 1) : 1, u = 1.05 * k * k / (k + .05), e = r.fled ? 1 - (1 - u) * (1 - u) : k * k * (3 - 2 * k), at = r.home.map((h, n) => lerp(r.from[n], h, e))
  at[1] += sin(PI * e) * (r.arch || 0); return at
}
// The bite that came first in time wins, not the message that came first. A dead heat goes to whoever has been here longer.
export const settle = claims => claims.reduce((a, b) => b.t < a.t || b.t === a.t && b.id < a.id ? b : a)
export const swatTimes = speed => ({hover: 1350 / speed, lock: 300 + 140 / speed, rest: 1175})

// seat(i, how, away, was) finds fly i somewhere to go: {home, up}, and for a flight {from, time, arch}. `how` is 'place', 'leave', 'flee' or
// 'arrive', `was` its record so far. It gives nothing if there is no free way. send(e) reaches everyone else. won/lost tell this player about its own bites.
export function createTable({seat, send, exposed = () => true, random = Math.random, won = () => {}, lost = () => {}}) {
  const s = {me: 1, host: 1, term: 0, round: {n: 0, start: 0}, flies: Array(COUNT).fill(null), strike: null}
  let heard = 0, last = 0, flushed = 0, beaten = 0, turn = 0, ready = 0, blows = 0
  const changed = new Set(), bites = new Map(), claims = new Map(), verdicts = new Map(), nests = new Map()
  const care = Array.from({length: COUNT}, () => ({alarm: 0, stay: 0, wait: 0})) // what only the host needs to know about a fly

  const hosting = () => s.host === s.me, running = t => t >= s.round.start && t < s.round.start + ROUND
  function put(i, r) { s.flies[i] = r; changed.add(i); Object.assign(care[i], {alarm: 0, stay: 7000 + random() * 9000, wait: 2300 + random() * 1200}) }
  const tell = (to, e) => to === s.me ? hear(s.me, e, last) : send(e)

  // ---------- coming and going ----------
  // `others` are the ids already at the table. With nobody there this player keeps what it had and hosts.
  function arrive(me, others, t) {
    const alone = !others.length
    s.me = me; s.host = alone ? me : 0; heard = t; claims.clear(); if (!alone) s.term = 0
    if (alone) for (let i = 0; i < COUNT; i++) changed.add(i)
  }
  function take(t) { s.host = s.me; s.term++; heard = t; claims.clear(); nests.clear(); ready = max(ready, t + 3000); for (let i = 0; i < COUNT; i++) { changed.add(i); care[i].alarm = 0; care[i].wait ||= 2300 + random() * 1200; care[i].stay ||= 7000 + random() * 9000 } }
  function elect(t, awake) {
    if (hosting()) { if (!awake.some(p => p.id === s.me)) s.host = 0; return }
    // A host that is known and gone is replaced at once. Not having heard from it, or not knowing it yet, takes patience.
    const gone = s.host && !awake.some(p => p.id === s.host)
    if (!(gone || t - heard > SILENT) || !awake.some(p => p.id === s.me)) return
    // The next in line takes over. If that one says nothing either, anyone does; of two hosts the later term or the lower id stays.
    if (min(...awake.filter(p => p.id !== s.host).map(p => p.id)) === s.me || t - heard > SILENT * 2) take(t)
  }

  // ---------- the host ----------
  function begin(t, crowd) {
    s.round = {n: s.round.n + 1, start: round(t + (crowd > 1 ? LEAD : ALONE))}; s.strike = null; claims.clear(); verdicts.clear(); nests.clear(); ready = s.round.start + 6000
    for (let i = 0; i < COUNT; i++) s.flies[i] = null
    for (let i = 0; i < COUNT; i++) { const {home, up} = seat(i, 'place', null, null), h = home.map(tidy); put(i, {v: 1, kind: PUT, t: 0, dur: 0, by: 0, from: h, home: h, up}) }
  }
  function fly(i, t, how, away, by) {
    const was = s.flies[i], c = care[i], way = seat(i, how, away, was)
    if (!way) { c.alarm = 0; c.stay = 1000 + random() * 2000; c.wait += 300; return } // boxed in: it tries again later
    const from = (way.from || was.home).map(tidy), home = way.home.map(tidy)
    put(i, {v: was.v + 1, kind: FLY, t: round(t + AHEAD), dur: round(1000 * (way.time || .7 + gap(from, home) * 1.1)), by, from, home, up: way.up, arch: way.arch || 0, fled: how === 'flee'})
  }
  // Running at a fly scares it, creeping up does not, but sitting right next to it for half a second does.
  function tend(dt, t, hunters) {
    for (let i = 0; i < COUNT; i++) {
      const r = s.flies[i], c = care[i]; if (!r || claims.has(i)) continue
      if (r.kind === CAUGHT) { if (t > r.t + c.wait) fly(i, t, 'arrive', null, 0); continue }
      if (!landed(r, t)) continue
      if ((c.stay -= dt * 1000) < 0) { fly(i, t, 'leave', null, 0); continue }
      let rate = -.8, who = null
      for (const p of hunters) if (!p.air) { const d = gap(r.home, p.at), k = d < .12 && p.speed > .06 ? (1 - d / .15) * 5 : d < .035 ? 2 : -.8; if (k > rate) { rate = k; who = p } }
      c.alarm = max(0, c.alarm + dt * rate); if (c.alarm > 1) fly(i, t, 'flee', who.at, who.id)
    }
  }
  function claim(id, i, v, bite, now, people) {
    const r = s.flies[i], t = now - s.round.start, key = i + '.' + v; if (!r) return
    if (verdicts.has(key)) return tell(id, {k: 'v', to: id, i, v, by: verdicts.get(key)})
    // Bitten just before it took off, by someone who had not heard yet: that counts.
    const known = r.kind !== CAUGHT && (r.v === v || r.v === v + 1 && r.kind === FLY && bite <= r.t), p = people.find(p => p.id === id)
    if (!known || bite < 0 || bite > ROUND || !p?.at || gap(p.at, spot(r, bite)) > FAR) return tell(id, {k: 'v', to: id, i, v, by: r.kind === CAUGHT ? r.by : 0})
    if (!claims.has(i)) claims.set(i, {at: t, all: []})
    const {all} = claims.get(i); if (!all.some(c => c.id === id)) all.push({id, t: clamp(bite, t - 800, t)})
  }
  function judge(t, hunters) {
    for (const [i, {at, all}] of claims) {
      const r = s.flies[i], first = settle(all), by = first.id, place = spot(r, first.t)
      if (t - at < CONTEST && (t > ROUND || hunters.some(p => !all.some(c => c.id === p.id) && gap(p.at, place) < REACH))) continue
      verdicts.set(i + '.' + r.v, by); if (r.kind === FLY) verdicts.set(i + '.' + (r.v - 1), by); if (verdicts.size > 128) verdicts.delete(verdicts.keys().next().value)
      claims.delete(i); put(i, {v: r.v + 1, kind: CAUGHT, t: round(t), dur: 0, by, from: place.map(tidy), home: place.map(tidy), up: r.up})
    }
  }
  // The swatter goes for whoever has hung around in one spot the longest.
  function hunt(now, hunters) {
    const time = (now - s.round.start) / 1000; let worst = null, most = lerp(7, 3.4, clamp(time / 90, 0, 1)) * 1000
    for (const p of hunters) {
      const n = nests.get(p.id); if (!n || gap(n.at, p.at) > .16) { nests.set(p.id, {at: p.at, since: now}); continue }
      if (now - n.since > most && !p.air && p.level > .5 && abs(p.at[0]) < .86 && abs(p.at[2]) < .48 && exposed(p.at)) { worst = p; most = now - n.since }
    }
    if (!worst || time < 13 || now < ready) return
    const speed = round(lerp(.72, 1.6, clamp(time / 110, 0, 1)) * 100) / 100, {hover, lock, rest} = swatTimes(speed)
    s.strike = {n: ++blows, who: worst.id, t: round(now - s.round.start + AHEAD), speed, yaw: round((random() - .5) * 90) / 100, at: worst.at.map(tidy), locked: null}
    ready = now + AHEAD + hover + lock + rest + lerp(6000, 3000, clamp(time / 90, 0, 1)); nests.get(worst.id).since = now; beaten = 0
  }

  // ---------- messages ----------
  const strikeOut = () => { const k = s.strike; return k && [k.n, k.who, k.t, round(k.speed * 100), round(k.yaw * 100), ...k.at.map(v => round(v * 1e4)), ...(k.locked || []).map(v => round(v * 1e4))] }
  function strikeIn(a) {
    if (!Array.isArray(a) || a.length !== 8 && a.length !== 11 || !a.every(v => whole(v, -1e9, 1e9)) || !whole(a[3], 50, 300) || a.slice(5).some(v => abs(v) > WIDE)) return
    blows = max(blows, a[0]); const locked = a.length === 11 ? a.slice(8).map(v => v / 1e4) : null
    if (s.strike?.n === a[0]) s.strike.locked ||= locked; else s.strike = {n: a[0], who: a[1], t: a[2], speed: a[3] / 100, yaw: a[4] / 100, at: a.slice(5, 8).map(v => v / 1e4), locked}
  }
  // What changed goes out first, then as many of the others as fit, in turn.
  function flush(t) {
    if (t - flushed < FLUSH || !changed.size && t - beaten < BEAT) return
    const e = {k: 'b', h: s.term, n: s.round.n, s: s.round.start, f: []}, k = strikeOut(); if (k) e.w = k
    let size = JSON.stringify(e).length; const add = i => { const r = s.flies[i]; if (!r) return true; const a = pack(i, r), n = JSON.stringify(a).length + 1; if (size + n > BYTES) return false; size += n; e.f.push(a); return true }
    const sent = new Set(); for (const i of [...changed].sort((a, b) => a - b)) { if (!add(i)) break; changed.delete(i); sent.add(i) }
    if (!changed.size) for (let n = 0; n < COUNT; n++) { const i = turn % COUNT; if (!sent.has(i) && !add(i)) break; turn++ }
    flushed = t; beaten = t; send(e)
  }
  let people = []
  function hear(from, e, t) {
    if (e.k === 'b') {
      if (![e.h, e.n, e.s].every(v => whole(v, 0, 1e15)) || !Array.isArray(e.f) || from === s.me) return
      if (e.h < s.term || e.h === s.term && s.host && from > s.host) return // someone who does not know yet that the host changed
      const anew = e.h > s.term || from !== s.host; s.host = from; s.term = e.h; heard = t; if (anew) { claims.clear(); changed.clear() }
      if (e.n !== s.round.n || e.s !== s.round.start) { if (e.n !== s.round.n || abs(e.s - s.round.start) > 1000) { s.flies.fill(null); s.strike = null; verdicts.clear() } s.round = {n: e.n, start: e.s} }
      for (const a of e.f.slice(0, COUNT)) { const got = unpack(a); if (got && (anew || !s.flies[got.i] || got.r.v > s.flies[got.i].v)) { s.flies[got.i] = got.r; care[got.i].wait = care[got.i].stay = 0 } }
      if (e.w) strikeIn(e.w)
    } else if (e.k === 'c') { if (hosting() && e.n === s.round.n && whole(e.i, 0, COUNT - 1) && whole(e.v, 1, 1e6) && whole(e.t, -1e6, 1e6)) claim(from, e.i, e.v, e.t, t, people)
    } else if (e.k === 'v') { const b = bites.get(e.i); if (e.to === s.me && b && b.v === e.v) end(e.i, b, e.by)
    } else if (e.k === 'l' && s.strike?.n === e.n && from === s.strike.who && Array.isArray(e.at) && e.at.length === 3 && e.at.every(v => whole(v, -WIDE, WIDE))) s.strike.locked ||= e.at.map(v => v / 1e4)
  }

  // ---------- this player ----------
  function end(i, b, by) { bites.delete(i); by === s.me ? won(i, b) : lost(i, by) }
  function bite(i, t, extra) {
    const r = s.flies[i]; if (!r || bites.has(i)) return false
    bites.set(i, {v: r.v, t: round(t - s.round.start), n: s.round.n, first: t, sent: -1e15, extra}); return true
  }
  function chase(t) {
    for (const [i, b] of bites) {
      const r = s.flies[i]
      if (b.n !== s.round.n) end(i, b, 0)
      else if (r && r.v > b.v && (r.kind === CAUGHT || r.kind === PUT || r.t < b.t)) end(i, b, r.kind === CAUGHT ? r.by : 0)
      else if (t - b.first > GIVE_UP) end(i, b, 0)
      else if (t - b.sent > RETRY && s.host) { b.sent = t; const e = {k: 'c', n: b.n, i, v: b.v, t: b.t}; hosting() ? claim(s.me, i, b.v, b.t, t, people) : send(e) }
    }
  }
  // Whoever is under the swatter says where it comes down: they are the one who has to see it right.
  function lock(n, at) { if (s.strike?.n !== n || s.strike.who !== s.me || s.strike.locked) return; const w = at.map(v => round(v * 1e4)); s.strike.locked = w.map(v => v / 1e4); send({k: 'l', n, at: w}) }

  // Everyone at the table, this player included: {id, away, waiting, hunting, at: [x, y, z], speed, air, level}
  function step(t, crowd) {
    const dt = clamp(t - last, 0, 100) / 1000; if (t - last > 1000) heard = max(heard, t); last = t; // after a sleep the others get a moment to be heard
    people = crowd; elect(t, crowd.filter(p => !p.away))
    if (hosting()) {
      const hunters = crowd.filter(p => p.hunting && !p.away)
      if (t > s.round.start + ROUND + (s.round.n ? REST : 0) && crowd.some(p => p.waiting && !p.away)) begin(t, crowd.filter(p => !p.away).length)
      const at = t - s.round.start; judge(at, hunters) // also after the bell, for what was bitten just before it
      if (running(t)) { tend(dt, at, hunters); hunt(t, hunters) }
    }
    chase(t); if (hosting()) flush(t)
  }
  return Object.assign(s, {step, hear, arrive, bite, lock, hosting, running, biting: i => bites.has(i),
    greet() { for (let i = 0; i < COUNT; i++) changed.add(i) },
    // The clock jumped, for instance from this computer's to the server's.
    shift(ms) { if (hosting() && s.round.n) s.round.start = round(s.round.start + ms); last += ms; heard += ms; ready += ms; flushed = beaten = 0; for (const b of bites.values()) { b.first += ms; b.sent += ms } for (const n of nests.values()) n.since += ms }})
}
