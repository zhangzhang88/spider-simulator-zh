// The shared table, played by several players over a make-believe relay that is late and loses messages.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createTable, settle, pack, unpack, spot, COUNT, ROUND, REST, LEAD, BYTES, SILENT, CAUGHT, FLY, PUT} from '../src/net/table.js'
import {createTrack, between, pack as packState, unpack as unpackState, STATE, LAG} from '../src/net/track.js'
import {createClock, createWire, read, ticket, worldOf, EVENTS} from '../src/net/wire.js'

const dice = (n = 7) => () => (n = n * 16807 % 2147483647) / 2147483647
// Players around one table. `late` is how long a message takes from one to another, `lose` decides which ones never arrive.
function kitchen({late = 60, lose = () => false, seed = 7} = {}) {
  const all = new Map(), post = []; let next = 1, t = 1_000_000
  const place = dice(seed + 1), k = {all, sent: [], get t() { return t },
    join(more = {}) {
      const id = next++, won = [], lost = []; const me = {id, won, lost, person: {id, away: false, waiting: false, hunting: true, at: [9, 0, 9], speed: 0, air: false, level: 1, ...more}}
      me.table = createTable({random: dice(seed + id), seat: () => ({home: [place() * 1.6 - .8, .004, place() * .86 - .43], up: [0, 1, 0]}), won: i => won.push(i), lost: (i, by) => lost.push([i, by]),
        send: e => { const text = JSON.stringify(e); assert.ok(text.length <= BYTES, 'an event of ' + text.length); k.sent.push([t, id, e]); for (const o of all.values()) if (o !== me && !lose(id, o.id, e)) post.push({at: t + late, to: o, from: id, text}) }})
      me.table.arrive(id, [...all.keys()], t); for (const o of all.values()) o.table.greet(); all.set(id, me); return me
    },
    leave(p) { all.delete(p.id) },
    run(ms, each = () => {}) { for (const end = t + ms; t < end;) { t += 16; for (let i = 0; i < post.length; i++) if (post[i].at <= t) { const {to, from, text} = post.splice(i--, 1)[0]; if (all.has(to.id)) to.table.hear(from, JSON.parse(text), t) } each(t); for (const p of all.values()) if (!p.asleep) p.table.step(t, [...all.values()].map(o => o.person)) } },
    get hosts() { return [...all.values()].filter(p => p.table.hosting()) }}
  return k
}
const start = (k, ...players) => { for (const p of players) p.person.waiting = true; k.run(400); for (const p of players) p.person.waiting = false; k.run(LEAD + 200) }
const same = (a, b) => assert.deepEqual(a.table.flies.map((r, i) => r && pack(i, r)), b.table.flies.map((r, i) => r && pack(i, r)))
const still = p => p.table.flies.findIndex(r => r && r.kind !== CAUGHT && r.kind === PUT)

test('a fly fits through the wire and comes out the same', () => {
  const r = {v: 12, kind: FLY, t: 70123, dur: 1890, by: 3, from: [-.8123, .0041, .4], home: [.7, .121, -.43], up: [.3, Math.sqrt(1 - .09 - .04), .2], arch: .19, fled: true}, got = unpack(JSON.parse(JSON.stringify(pack(4, r))))
  assert.equal(got.i, 4); for (const k of ['v', 'kind', 't', 'dur', 'by', 'arch', 'fled']) assert.equal(got.r[k], r[k]); for (const k of ['from', 'home', 'up']) got.r[k].forEach((v, i) => assert.ok(Math.abs(v - r[k][i]) < 1e-4))
  for (const bad of [null, [], [1, 2], pack(18, r), pack(4, {...r, kind: 3}), pack(4, {...r, arch: 2}), pack(4, {...r, from: [99, 0, 0]}), pack(4, r).map(String)]) assert.equal(unpack(bad), null)
})
test('the first bite wins, whatever order the messages come in', () => {
  const a = {id: 2, t: 5000}, b = {id: 5, t: 4990}, c = {id: 1, t: 5000}
  assert.equal(settle([a, b]), b); assert.equal(settle([b, a]), b); assert.equal(settle([a, c]), c, 'a dead heat goes to the one who was here first'); assert.equal(settle([c, a]), c)
})
test('everyone sees the same flies in the same round', () => {
  const k = kitchen(), a = k.join(), b = k.join(), c = k.join(); start(k, a, b, c); k.run(20_000)
  assert.deepEqual(k.hosts, [a]); assert.equal(b.table.round.n, 1); assert.deepEqual(b.table.round, a.table.round); k.run(1, () => {}); const calm = [a, b, c].map(p => p.table.flies.filter(Boolean).length); assert.deepEqual(calm, [COUNT, COUNT, COUNT])
  // What the host has just changed is still on its way, so compare what is older than that.
  a.table.flies.forEach((r, i) => { if (k.t - a.table.round.start - r.t > 400) assert.deepEqual(pack(i, b.table.flies[i]), pack(i, r)) })
})
test('two spiders bite the same fly: one catch, for the earlier bite, even if its message is later', () => {
  const k = kitchen(), a = k.join(), b = k.join(), c = k.join(); start(k, a, b, c)
  const i = still(a), at = a.table.flies[i].home; for (const p of [b, c]) Object.assign(p.person, {at, air: true})
  c.table.bite(i, k.t); k.run(48); b.table.bite(i, k.t - 90) // b bit 90 ms before now, c 48 ms before now; c's claim is ahead on the way
  k.run(900); assert.deepEqual(b.won, [i]); assert.deepEqual(c.won, []); assert.deepEqual(c.lost, [[i, b.id]]); for (const p of [a, b, c]) { assert.equal(p.table.flies[i].kind, CAUGHT); assert.equal(p.table.flies[i].by, b.id) }
})
test('a fly in the air is caught where the winner bit it, not where the first message says', () => {
  const k = kitchen(), a = k.join(), b = k.join(), c = k.join(); start(k, a, b, c); const i = still(a), t = k.t - a.table.round.start, r = {v: 9, kind: FLY, t: t - 500, dur: 1000, by: 0, from: [0, .004, 0], home: [.3, .004, 0], up: [0, 1, 0], arch: .07}
  a.table.flies[i] = r; const at = spot(r, t); for (const p of [b, c]) Object.assign(p.person, {at, air: true}); for (const [p, ago] of [[c, 0], [b, 120]]) a.table.hear(p.id, {k: 'c', n: 1, i, v: 9, t: t - ago}, k.t)
  k.run(300); const got = a.table.flies[i]; assert.equal(got.kind, CAUGHT); assert.equal(got.by, b.id); spot(r, t - 120).forEach((v, n) => assert.ok(Math.abs(v - got.home[n]) < 1e-3))
})
test('the host gets no head start on a fly that is contested', () => {
  const k = kitchen(), a = k.join(), b = k.join(); start(k, a, b); const i = still(a), at = a.table.flies[i].home; for (const p of [a, b]) Object.assign(p.person, {at, air: true})
  b.table.bite(i, k.t); k.run(32); a.table.bite(i, k.t); k.run(900); assert.deepEqual(b.won, [i]); assert.deepEqual(a.won, []); assert.deepEqual(a.lost, [[i, b.id]])
})
test('a fly bitten just before the bell counts, for the earlier bite', () => {
  const k = kitchen(), a = k.join(), b = k.join(), c = k.join(); start(k, a, b, c); const end = a.table.round.start + ROUND; k.run(end - 90 - k.t); const i = a.table.flies.findIndex(r => r.kind !== CAUGHT && r.t + r.dur < ROUND - 1000), at = a.table.flies[i].home; for (const p of [b, c]) Object.assign(p.person, {at, air: true})
  c.table.bite(i, k.t); k.run(32); b.table.bite(i, k.t - 40); k.run(90); assert.ok(!a.table.running(k.t)); for (const p of [a, b, c]) p.person.hunting = false; k.run(900); assert.deepEqual(b.won, [i]); assert.deepEqual(c.lost, [[i, b.id]])
})
test('a bite counts once, however often it is claimed', () => {
  // The answers to b get lost for a second, so it keeps asking.
  let deaf = false; const k = kitchen({lose: (from, to) => deaf && to === 2}), a = k.join(), b = k.join(); start(k, a, b); const i = still(b); Object.assign(b.person, {at: b.table.flies[i].home, air: true})
  deaf = true; b.table.bite(i, k.t); k.run(1000); assert.deepEqual(b.won, []); assert.ok(k.sent.filter(([, id, e]) => id === b.id && e.k === 'c').length >= 2); deaf = false; k.run(1500); assert.deepEqual(b.won, [i]); assert.deepEqual(b.lost, [])
})
test('a bite just before a fly took off counts, one after it does not', () => {
  for (const [after, wins] of [[20, true], [400, false]]) {
    const k = kitchen(), a = k.join(), b = k.join(); start(k, a, b); const i = still(b), home = b.table.flies[i].home, v = b.table.flies[i].v; Object.assign(b.person, {at: home, air: true})
    Object.assign(a.person, {at: [home[0], home[1], home[2] + .02], speed: .2}); let left = 0
    for (let n = 0; n < 150 && !left; n++) { k.run(16); if (a.table.flies[i].v > v) left = 1 } assert.ok(left, 'a running spider scared it off'); assert.equal(a.table.flies[i].v, v + 1); assert.equal(a.table.flies[i].by, a.id)
    // Ask the way b would have if it had not heard yet.
    a.table.hear(b.id, {k: 'c', n: 1, i, v, t: a.table.flies[i].t - 120 + after}, k.t); Object.assign(a.person, {at: [9, 0, 9]}); k.run(300); assert.equal(a.table.flies[i].kind === CAUGHT, wins, `${after} ms`)
  }
})
test('nobody catches a fly from the other end of the table', () => {
  const k = kitchen(), a = k.join(), b = k.join(); start(k, a, b); const i = still(b), [x, y, z] = b.table.flies[i].home; Object.assign(b.person, {at: [x + .4, y, z], air: true}); b.table.bite(i, k.t); k.run(900); assert.deepEqual(b.won, []); assert.deepEqual(b.lost, [[i, 0]])
  // Nor does someone the host has not seen anywhere.
  a.table.hear(77, {k: 'c', n: 1, i, v: a.table.flies[i].v, t: k.t - a.table.round.start}, k.t); k.run(300); assert.notEqual(a.table.flies[i].kind, CAUGHT)
})
test('whoever comes late has the whole table within a moment', () => {
  const k = kitchen(), a = k.join(), b = k.join(); start(k, a, b); k.run(30_000); const c = k.join(); k.run(450)
  assert.deepEqual(c.table.round, a.table.round); assert.equal(c.table.flies.filter(Boolean).length, COUNT); assert.ok(!c.table.hosting()); assert.deepEqual(k.hosts, [a])
  a.table.flies.forEach((r, i) => { if (k.t - a.table.round.start - r.t > 200) assert.deepEqual(pack(i, c.table.flies[i]), pack(i, r)) })
})
test('with a third of the messages lost the tables still agree', () => {
  const r = dice(99), k = kitchen({lose: () => r() < .34}), a = k.join(), b = k.join(), c = k.join(); start(k, a, b, c); k.run(25_000); const {hosts: [host, ...more]} = k; assert.deepEqual(more, [], 'one host, even if it had to change')
  // A fly that has not moved for a few seconds must be the same everywhere.
  host.table.flies.forEach((r, i) => { if (k.t - host.table.round.start - r.t > 6000) for (const p of [a, b, c]) assert.deepEqual(pack(i, p.table.flies[i]), pack(i, r)) })
})
test('when the host drops the next one takes over and the round goes on', () => {
  const k = kitchen(), a = k.join(), b = k.join(), c = k.join(); start(k, a, b, c); k.run(8000); const {round} = b.table, was = b.table.flies.map((r, i) => pack(i, r)); k.leave(a); k.run(400)
  assert.deepEqual(k.hosts, [b]); assert.deepEqual(b.table.round, round); assert.ok(b.table.flies.filter((r, i) => String(pack(i, r)) === String(was[i])).length > COUNT - 5, 'the flies stay where they were'); k.run(1500); assert.equal(c.table.host, b.id)
  const i = still(c); Object.assign(c.person, {at: c.table.flies[i].home, air: true}); c.table.bite(i, k.t); k.run(900); assert.deepEqual(c.won, [i], 'the new host settles catches')
})
test('a host that falls asleep is replaced, and does not take the table back when it wakes', () => {
  const k = kitchen(), a = k.join(), b = k.join(); start(k, a, b); k.run(3000); a.asleep = true; k.run(SILENT + 800); assert.ok(b.table.hosting()); a.asleep = false; k.run(1500); assert.deepEqual(k.hosts, [b]); assert.equal(a.table.host, b.id)
  // The same when it says so first.
  b.person.away = true; k.run(300); assert.deepEqual(k.hosts, [a]); b.person.away = false; k.run(3000); assert.deepEqual(k.hosts, [a])
})
test('the next round starts when someone is ready, and not before the last one is over', () => {
  const k = kitchen(), a = k.join(), b = k.join(); start(k, a, b); const first = a.table.round.start; b.person.waiting = true; k.run(ROUND - 8000); assert.equal(a.table.round.n, 1); k.run(8000 + REST + LEAD); assert.equal(a.table.round.n, 2); assert.equal(b.table.round.n, 2); assert.ok(a.table.round.start >= first + ROUND + REST)
})
test('the swatter goes for whoever sits still, and all agree on where it lands', () => {
  const k = kitchen(), a = k.join(), b = k.join({at: [.2, .005, .1]}); start(k, a, b); let t = 0; k.run(30_000, () => { a.person.at = [Math.sin(t += .01) * .5, .005, 0] }); const s = a.table.strike; assert.ok(s); assert.equal(s.who, b.id); assert.equal(b.table.strike.n, s.n)
  a.table.lock(s.n, [0, 0, 0]); assert.equal(s.locked, null, 'only the one it is after may say'); b.table.lock(s.n, [.21, 0, .12]); k.run(200); assert.deepEqual(a.table.strike.locked, [.21, 0, .12])
})
test('the host stays under the limits of the server', () => {
  const k = kitchen(), all = Array.from({length: 6}, () => k.join()); start(k, ...all); let n = 0; const r = dice(5)
  k.run(40_000, () => { if (++n % 3) return; for (const p of all) { p.person.at = [r() * 1.6 - .8, .005, r() * .8 - .4]; p.person.speed = .2 } })
  for (let s = 0; s < 40; s++) assert.ok(k.sent.filter(([t, id]) => id === 1 && t > 1_004_000 + s * 1000 && t <= 1_005_000 + s * 1000).length <= EVENTS)
})
test('other spiders are drawn between places they were at', () => {
  const pose = (t, x, more) => unpackState(packState({t, at: [x, .005, 0], q: [0, 0, 0, 1], mode: 'ground', flight: 0, crouch: 0, ready: 0, here: true, waiting: false, flat: false, away: false, over: false, score: 100, run: 1, caught: 1, colour: 2, ...more}), t + 40)
  assert.equal(packState({at: [0, 0, 0], q: [0, 0, 0, 1], mode: 'air', t: 5, flight: 0, crouch: 0, ready: 0, score: 0, run: 0, caught: 0, colour: 0}).length, STATE)
  const t0 = 1_764_800_000_000, a = pose(t0, .1); assert.equal(a.t, t0); assert.equal(a.colour, 2); assert.equal(a.here, true)
  // 15 snapshots a second at .2 m/s, 90 to 130 ms on the way, every fifth one lost.
  const track = createTrack(), r = dice(3); let last = null, worst = 0; const box = []; for (let n = 0; n < 90; n++) if (n % 5) box.push({at: t0 + n * 66 + 90 + r() * 40, p: pose(t0 + n * 66, n * .0132)})
  for (let t = t0 + 200; t < t0 + 5500; t += 16) { while (box[0]?.at <= t) { const {p} = box.shift(); track.push(p, t) } const p = track.at(t); if (t > t0 + 1500) { worst = Math.max(worst, Math.abs(p.at[0] - last)); assert.ok(p.speed < .3) } last = p.at[0] }
  assert.ok(worst < .0066, 'no jumps: at most twice the usual step, was ' + worst); assert.ok(track.lag >= LAG.least && track.lag <= LAG.most)
  const far = createTrack(); far.push(pose(t0, 0), t0 + 50); far.push(pose(t0 + 66, .6), t0 + 116); assert.equal(far.at(t0 + 66 + far.lag - 5).cut, true, 'a new start is a cut, not a glide')
  assert.deepEqual(between([0, 0, 0, 1], [0, 0, 0, -1], .5).map(Math.abs), [0, 0, 0, 1])
  for (const bad of [null, [1], Array(STATE).fill('1'), [0, 9e9, ...Array(STATE - 2).fill(0)]]) assert.equal(unpackState(bad, 0), null)
})
test('the clock follows the least late message', () => {
  const c = createClock(1000), r = dice(4); assert.equal(c.set, false); assert.ok(Math.abs(c.hear(900_000, 50) - 898_950) < 1e-6); for (let n = 1; n < 200; n++) c.hear(900_000 + n * 50, 50 + n * 50 - 20 + r() * 80); const off = c.at(0) - 899_950; assert.ok(off > 0 && off <= 20, 'off by ' + off)
})
test('only what the protocol allows gets in', () => {
  for (const bad of ['', '{', '[]', '{"t":"join"}', '{"t":"event","from":"1"}', '{"t":"snap","players":[]}', '{"t":"welcome","id":7}', '{"t":"what"}']) assert.equal(read(bad), null)
  assert.deepEqual(read('{"t":"snap","time":5,"players":[["a",1,2],["!",3]]}').players, [[10, [1, 2]]]); assert.equal(read('{"t":"join","player":{"id":"z","name":"Mia"}}').player.id, 35)
  assert.equal(worldOf('Mia & Bo\'s table!'), 'mia-bo-s-table'); assert.equal(worldOf(''), 'breakfast'); assert.match(worldOf('ü'.repeat(80) + 'x'.repeat(80)), /^[a-z0-9-]{1,32}$/)
})
test('no ticket, no connection', async () => {
  const win = {location: {search: '?room=x&mp=ws://127.0.0.1:1/v1/spider-simulator'}}; win.parent = win; assert.equal(await ticket(win), null, 'a shipped game takes no server from its address'); assert.equal((await ticket(win, {dev: true})).server, 'ws://127.0.0.1:1/v1/spider-simulator')
  assert.equal(await ticket({location: {search: ''}, OWA: {realtime: {session: async () => ({server: 'http://x', ticket: 't'})}}}), null); assert.equal(await ticket({location: {search: ''}, OWA: {realtime: {session() { throw new Error('not signed in') }}}}), null); let opened = 0; const said = []
  await createWire({world: 'x', session: async () => null, on: {status: s => said.push(s), message() {}}, open: () => { opened++; return {} }}).connect(); assert.equal(opened, 0); assert.deepEqual(said, ['connecting', 'none'])
})
test('says hello the way the server wants it, and holds back before the limit', async () => {
  const out = [], said = []; let t = 0; const socket = {readyState: 1, send: m => out.push(JSON.parse(m)), close() {}}, w = createWire({world: 'x', session: async () => ({server: 'wss://a', ticket: 'owa1.a.b'}), now: () => t, open: () => socket, on: {status: s => said.push(s), message() {}}})
  await w.connect(); socket.onopen(); assert.deepEqual(out, [{t: 'hello', v: 1, ticket: 'owa1.a.b', world: 'x', profile: {}}]); for (let i = 0; i < 40; i++) w.event({k: 'x'}); assert.equal(out.length, 1 + EVENTS); t = 1001; assert.ok(w.event({k: 'x'}))
  socket.onclose({code: 4409}); assert.equal(said.at(-1), 'elsewhere')
})
test('somebody who leaves the page hangs up, and comes back when the page does', async () => {
  const said = []; let opened = 0, socket; const open = () => { opened++; return socket = {readyState: 1, send() {}, close() { this.readyState = 3; this.onclose({code: 1005}) }} }
  const w = createWire({world: 'x', session: async () => ({server: 'wss://a', ticket: 'owa1.a.b'}), open, on: {status: s => said.push(s), message() {}}})
  await w.connect(); w.leave(); assert.equal(w.online, false); assert.equal(said.at(-1), 'offline'); await new Promise(r => setTimeout(r, 1150)); assert.equal(opened, 2); assert.equal(w.online, true); w.close()
})
test('if the next in line is frozen too, someone else hosts', () => {
  const k = kitchen(), a = k.join(), b = k.join(), c = k.join(); start(k, a, b, c); a.asleep = b.asleep = true; k.run(SILENT * 2 + 800); assert.ok(c.table.hosting()); b.asleep = false; k.run(1500); assert.ok(!b.table.hosting()); assert.equal(b.table.host, c.id)
})
test('two who sit down at once end up with one host', () => {
  const k = kitchen(), a = k.join(), b = k.join(); b.table.arrive(b.id, [], k.t); assert.equal(k.hosts.length, 2); a.person.waiting = true; k.run(2000); assert.deepEqual(k.hosts, [a]); assert.deepEqual(b.table.round, a.table.round)
})
test('a round begun alone gives way to the one at the table', () => {
  const k = kitchen(), a = k.join(), b = k.join({at: [.3, .005, 0]}); b.table.arrive(b.id, [], k.t); b.table.step(k.t, [{...b.person, waiting: true}]); assert.equal(b.table.round.n, 1); k.run(3000, () => {}); start(k, a); k.run(1500)
  b.table.arrive(b.id, [a.id], k.t); a.table.greet(); k.run(600); assert.deepEqual(b.table.round, a.table.round); assert.deepEqual(k.hosts, [a]); same(a, b)
})
