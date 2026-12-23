// Hunting at a shared table. Loaded only when the page is opened with ?room=. It takes the places of the flies and the
// swatter of the single player game, with the same handles, and follows the round everyone shares.
import * as T from 'three'
import {START} from '../player.js'
import {blow} from '../swatter.js'
import {createTable, spot, swatTimes, ROUND, LAST, CAUGHT, FLY} from './table.js'
import {createWire, createClock, ticket, worldOf} from './wire.js'
import {createRival, shade, COLOURS, LAYER} from './rivals.js'
import {pack, unpack} from './track.js'

const V = T.Vector3, UP = new V(0, 1, 0), NOWHERE = new V(0, -9, 0), {smoothstep} = T.MathUtils
const SEND = 66, IDLE = 500 // ms between states while hunting, and while only watching

export function join({room, dev, game, scene, camera, bvh, player, flies: own, swatter: tool, caught, toast, audio, exposed, coarse}) {
  const rivals = new Map(), names = new Map(), people = [], frustum = new T.Frustum(), m4 = new T.Matrix4(), v = new V(), look = new T.Quaternion(), list = document.createElement('ul'), css = n => '#' + shade(n).toString(16).padStart(6, '0')
  list.id = 'rivals'; document.body.append(list); camera.layers.enable(LAYER)
  // The run this player is on belongs to a round; `best` is its best run in it.
  const run = {round: 0, waiting: false, entered: false, best: 0, counted: 0}
  const seat = new V(9, 9, 9)
  let me = 1, colour = 1, last = 0, sent = 0, counting = 0, status = 'connecting', board = '', seated = false, moving = 0, shown = 0, now = 0
  const clock = createClock(Date.now() - performance.now()), here = () => clock.at(performance.now())

  const table = createTable({
    // The host's own flies find the way, and everyone flies it.
    seat(i, how, away, was) {
      const f = own.flies[i]; if (how === 'place') own.place(f)
      else if (how === 'arrive') { own.arrive(f); if (!f.alive) return null }
      else { f.pos.fromArray(was.home); own.leave(f, away && v.fromArray(away), how === 'flee'); if (f.trip) return null }
      return {home: f.home.toArray(), up: f.up.toArray(), from: f.from.toArray(), time: f.time, arch: f.arch}
    },
    send: e => wire.event(e), exposed: at => exposed(v.fromArray(at)),
    won(i, b) { caught(b.extra.at, b.extra.air) },
    lost(i, by) { const f = own.flies[i]; f.held = 0; f.g.visible = false; if (by) toast(`${names.get(by) || '有人'}下手更快`, true) }
  })

  // ---------- the others ----------
  function meet({id, name, state}) {
    names.set(id, name); part(id); rivals.set(id, {id, name, colour: 0, state: null, body: null, tag: null}); hear(id, state)
  }
  function hear(id, state) {
    const r = rivals.get(id), p = unpack(state, here()); if (!r || !p) return; r.state = p
    if (p.colour !== r.colour) { r.colour = p.colour; r.body?.paint(p.colour); r.tag?.style.setProperty('--c', css(p.colour)); dress() }
    if (p.here && !r.body) { // someone who only looks on costs nothing
      r.body = createRival({scene, bvh, id, name: r.name, colour: r.colour, thrift: coarse})
      r.tag = document.createElement('div'); r.tag.className = 'tag'; r.tag.append(document.createElement('i'), r.name); r.tag.style.setProperty('--c', css(r.colour)); document.querySelector('#shade').after(r.tag) // behind the buttons and the menu
    }
    r.body?.track.push(p, here())
  }
  function part(id) { const r = rivals.get(id); if (!r) return; r.body?.remove(); r.tag?.remove(); rivals.delete(id) }
  // Everyone has a colour of their own. If two pick the same one at once, whoever came later picks again.
  function dress() {
    const others = [...rivals.values()]; if (colour && !others.some(r => r.colour === colour && r.id < me)) return
    colour = COLOURS.findIndex((_, i) => !others.some(r => r.colour === i + 1)) + 1; sent = 0
  }
  function message(m, at) {
    const t = clock.at(at)
    if (m.t === 'welcome') { for (const id of [...rivals.keys()]) part(id); me = m.id; for (const p of m.players) meet(p); table.arrive(me, m.players.map(p => p.id), t); colour = 0; dress(); if (run.entered && run.waiting && player.pos.distanceTo(seat) < .002) sit(); share(t) } // it sat down before it knew who is here
    else if (m.t === 'snap') { if (m.jump) { table.shift(m.jump); sent = 0; for (const r of rivals.values()) if (r.body) r.body.track.list.length = 0 } for (const [id, s] of m.players) if (id !== me) hear(id, s) }
    else if (m.t === 'join') { meet(m.player); table.greet(); if (run.entered) toast(`${m.player.name} 加入了`) }
    else if (m.t === 'leave') { const r = rivals.get(m.id); if (r?.state?.here && run.entered) toast(`${r.name} 离开了`, true); part(m.id) }
    else if (m.t === 'event') table.hear(m.from, m.e, t)
  }
  const SAY = {none: ['这张桌子只在 Open Web Arcade 上有，先独自捕猎', true], full: ['每张桌子都满了，先独自捕猎', true], elsewhere: ['你已经在另一个标签页坐在这张桌子上了', true], refused: ['连不上这张桌子，先独自捕猎', true], offline: ['连接断了，先独自捕猎一会儿', true]}
  const wire = createWire({world: worldOf(room), session: () => ticket(window, {dev}), clock, on: {message, status(name, detail) {
    const back = status === 'offline'; if (name === 'connecting' || name === status) return; status = name
    if (name !== 'online') { for (const id of [...rivals.keys()]) part(id); table.arrive(me, [], here()); toast(...SAY[name], 2600) }
    else if (back) toast('回到桌子了'); else if (/~\d+$/.test(detail)) toast('那张桌子满了，这是下一张', false, 2600)
  }}})

  // ---------- this player ----------
  const playing = () => game.screen === 'play' && !game.over, waiting = () => run.waiting && game.screen === 'play' && status !== 'connecting' // until then there may be a round to join
  function share(t) {
    const p = player, air = p.mode === 'air' || p.mode === 'push'
    wire.state(pack({t: clock.set ? t : 0, at: p.pos.toArray(), q: p.orientation.toArray(), mode: p.mode, flight: air ? p.airTime / Math.max(.02, p.flight) : 0, crouch: Math.max(p.landing, p.charging ? smoothstep(p.ready, 0, .12) : 0), ready: p.charging ? smoothstep(p.ready, 0, .16) : 0,
      here: clock.set && run.entered, waiting: waiting(), flat: !!p.squash && !!game.over, away: document.hidden, over: !playing(), score: run.best, run: run.round, caught: run.counted, colour}))
    sent = t
  }
  function crowd(t) {
    people.length = 0; people.push({id: me, away: document.hidden, waiting: waiting(), hunting: playing() && run.entered && !run.waiting, at: player.pos.toArray(), speed: player.vel.length(), air: player.mode !== 'ground', level: player.up.y})
    for (const r of rivals.values()) { const p = r.state; if (!p) { people.push({id: r.id, away: false}); continue }
      const list = r.body?.track.list || [], a = list.at(-2), b = p, speed = a ? Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]) / Math.max(.02, (b.t - a.t) / 1000) : 0
      people.push({id: r.id, away: p.away, waiting: p.waiting, hunting: p.here && !p.over && !p.waiting, at: p.at, speed, air: p.mode !== 'ground', level: 1 - 2 * (p.q[0] ** 2 + p.q[2] ** 2)}) }
    return people
  }
  // Nobody starts on top of somebody else. The welcome says who is at the table, but not yet where: two who start at the
  // same moment would pick the same spot, so each begins looking at a place of their own.
  function sit() {
    const taken = [...rivals.values()].filter(r => r.state?.here).map(r => r.state.at), at = new V(), ray = new T.Ray(new V(), new V(0, -1, 0))
    const places = [[0, 0], [-.04, .01], [.04, .01], [-.08, 0], [.08, 0], [-.02, .045], [.03, .05], [-.06, .05]], mine = [...rivals.keys()].filter(id => id < me).length % places.length
    for (const [x, z] of [...places.slice(mine), ...places.slice(0, mine)]) {
      at.set(START.at.x + x, START.at.y, START.at.z + z); ray.origin.set(at.x, .3, at.z); const hit = bvh.raycastFirst(ray, T.DoubleSide)
      if (!hit || Math.abs(hit.point.y) > .002 || taken.some(p => Math.hypot(p[0] - at.x, p[2] - at.z) < .03)) continue
      for (const p of [player.pos, player.safe, player.launch]) p.copy(at); break
    }
    seat.copy(player.pos)
  }
  // Sit down at the table: into the round if there is enough of it left, otherwise ready for the next.
  function enter() {
    run.entered = true; const t = here(), left = table.round.start + ROUND - t; run.waiting = !(table.round.n && left > LAST && t >= table.round.start); if (!run.waiting) { if (run.round !== table.round.n) run.best = run.counted = 0; run.round = table.round.n } else counting = 0
    sit(); sent = 0; if (SAY[status]) toast(...SAY[status], 2600) // the menu has no room for it
  }
  function follow(t) {
    if (!run.entered) return
    if (run.waiting) {
      const {n, start} = table.round, left = Math.ceil((start - t) / 1000)
      if (status === 'connecting') { if (counting !== -2) { counting = -2; toast('正在找桌子', false, 2400) } }
      else if (table.running(t) && n !== run.round && start + ROUND - t > LAST) { run.waiting = false; run.round = n; run.best = run.counted = 0; Object.assign(game, {score: 0, caught: 0, combo: 0, elapsed: 0, longest: 0, sent: false}); document.querySelector('#points').textContent = '0'; toast('开始！'); audio.play('go') }
      else if (left > 0 && left <= 4 && left !== counting) { counting = left; toast(String(left), false, 800) }
      else if (left <= 0 && table.running(t) && counting !== -1) { counting = -1; toast('下一轮马上开始', false, 2400) }
      game.time = ROUND / 1000
    } else {
      game.time = run.round === table.round.n ? Math.min(ROUND, table.round.start + ROUND - t) / 1000 : 0
      if (game.score > run.best) run.best = game.score; run.counted = Math.max(run.counted, game.caught)
    }
    // The clock belongs to everyone, so nothing slows it down, and the swatter is called by the host.
    game.slow = 1; game.onTable = 0
  }
  // In a round the list has another place on a phone, so it fades out, moves and comes back.
  function settle() {
    const playing = game.screen === 'play'; if (playing === seated) return; seated = playing
    list.classList.add('off'); clearTimeout(moving); moving = setTimeout(() => { list.classList.toggle('playing', seated); list.classList.remove('off') }, 300)
  }
  function standings() {
    settle()
    const n = table.round.n, rows = [{me: true, name: '你', colour, score: run.round === n || run.waiting ? run.best : 0, on: run.entered}, ...[...rivals.values()].filter(r => r.state?.here).map(r => ({name: r.name, colour: r.colour, score: r.state.run === n ? r.state.score : 0, on: !r.state.away}))]
    const text = JSON.stringify(rows.sort((a, b) => b.score - a.score)); if (text === board) return; board = text
    list.replaceChildren(...(rows.length < 2 ? [] : rows).map(r => { const li = document.createElement('li'), dot = document.createElement('i'), name = document.createElement('span'), score = document.createElement('b'); dot.style.setProperty('--c', css(r.colour)); name.textContent = r.name; score.textContent = r.score.toLocaleString('zh-CN'); li.className = (r.me ? 'me' : '') + (r.on ? '' : ' out'); li.append(dot, name, score); return li }))
  }

  // Once a frame, before the game does anything.
  function step(real) {
    const t = now = here(); table.step(t, crowd(t)); follow(t)
    if (t - sent >= (run.entered && game.screen === 'play' ? SEND : IDLE)) share(t)
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const r of rivals.values()) if (r.body) {
      r.body.eating = table.flies.some(f => f?.kind === CAUGHT && f.by === r.id && t - table.round.start - f.t < 1500); r.body.update(real, t, frustum, camera.position)
      v.copy(r.body.pos).addScaledVector(UP, .013).project(camera); const near = r.body.shown && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && ['play', 'pause', 'over'].includes(game.screen)
      r.tag.style.opacity = near ? 1 : 0; if (near) r.tag.style.transform = `translate(${(v.x * 50 + 50) * innerWidth / 100}px,${(50 - v.y * 50) * innerHeight / 100}px) translate(-50%,-100%)`
    }
    standings()
  }
  // A page in the background draws nothing, so it cannot host. It says so before it goes quiet.
  document.addEventListener('visibilitychange', () => { const t = here(); table.step(t, crowd(t)); share(t) })

  // ---------- flies and swatter, as the game knows them ----------
  const seen = [], frames = {t: 0}
  function mirror(dt, t) {
    const time = t - table.round.start, on = table.running(t) && !(run.waiting && run.entered)
    own.flies.forEach((f, i) => {
      const r = on ? table.flies[i] : null; f.stay = f.wait = 1e9
      if (table.biting(i)) { f.alive = false; return }
      if (!r || r.kind === CAUGHT) { f.alive = false; if (r?.by !== me) f.held = Math.min(f.held, 0); seen[i] = r; return }
      if (seen[i] !== r) {
        const back = !f.alive || r.kind !== FLY; seen[i] = r; f.from.fromArray(r.from); f.home.fromArray(r.home); f.up.fromArray(r.up); f.time = Math.max(.001, r.dur / 1000); f.arch = r.arch || 0; f.fled = !!r.fled; f.alive = true; f.held = 0
        if (back) { f.pos.fromArray(spot(r, time)); f.prev.copy(f.pos); f.pop = r.kind === FLY ? 0 : 1; f.yaw = f.turn = Math.random() * 6.28; f.pitch = 0; f.tilt.setFromUnitVectors(UP, f.up) }
        if (r.kind === FLY && r.by === me) scared = true;
      }
      f.g.visible = true; f.alarm = Math.min(f.alarm, .7); f.trip = r.kind === FLY ? Math.min(1, Math.max(0, (time - r.t) / r.dur - dt * 1000 / r.dur)) : 1
    })
  }
  let scared = false
  const flies = Object.create(own, {
    reset: {value: menu => { if (!menu) enter() }},
    update: {value(dt, time, at, how, onCatch, onScare) {
      const t = now; scared = false; mirror(dt, t); if (scared) onScare()
      const found = own.update(dt, (t - table.round.start) / 1000, playing() && !run.waiting ? at : NOWHERE, how, p => { const i = own.flies.findIndex(f => f.pos === p); table.bite(i, t, {at: p.clone(), air: player.mode === 'air' && player.leaping}) }, () => {})
      // What the others have in their jaws.
      table.flies.forEach((r, i) => { const b = r?.kind === CAUGHT && r.by !== me && rivals.get(r.by)?.body, age = t - table.round.start - (r?.t || 0); if (!b?.shown || age > 1500 || table.biting(i)) return; const {g} = own.flies[i]; g.visible = true; g.position.copy(b.mouth); g.quaternion.copy(b.facing).multiply(CROSS); g.scale.setScalar(size * (1 - .5 * smoothstep(age, 900, 1500))) })
      return found
    }}
  })
  const CROSS = new T.Quaternion().setFromEuler(new T.Euler(.15, 1.45, 0, 'YXZ')), size = own.flies[0].g.scale.x
  const swatter = Object.create(tool, {
    reset: {value() {}},
    update: {value(dt, at, vel, grounded, events) {
      const t = now, k = table.strike, time = t - table.round.start, gone = t - frames.t; frames.t = t
      if (gone > 1000 || !table.running(t) && tool.phase === 'hover') tool.reset()
      let step = gone / 1000
      if (k && k.n !== shown && time >= k.t) {
        shown = k.n; const late = time - k.t; if (late < swatTimes(k.speed).hover) { tool.start(v.fromArray(k.at), k.speed); tool.yaw = k.yaw; step = late / 1000; if (k.who === me && playing()) { audio.play('warn'); toast('快跑！', true, 900) } }
      }
      if (tool.phase === 'away') return tool.update(step, at, vel, grounded, events)
      const mine = k?.who === me, other = !mine && rivals.get(k?.who)?.body
      // Once the one it is after has said where it comes down, it comes down there for everybody, and as high.
      if (k?.locked && !mine && (tool.phase === 'lock' || tool.phase === 'slam')) {
        v.set(k.locked[0], tool.at.y, k.locked[2]); if (tool.at.distanceTo(v) > 1e-5) { tool.at.lerp(v, tool.phase === 'slam' ? 1 : 1 - Math.exp(-step * 18)); drape(at) }
        tool.top = k.locked[1]
      }
      const was = tool.phase
      // It follows the one it is after. The rest is each spider's own business: am I under it?
      if (was === 'hover') tool.update(step, mine ? at : other?.shown ? other.pos : tool.at, mine ? vel : NONE, grounded, events)
      else tool.update(step, at, vel, grounded, {...events, hit: (how, ...rest) => events.hit(playing() && !run.waiting ? how : MISS, ...rest)})
      if (tool.phase === 'stay' && !tool.body) for (const r of rivals.values()) if (r.state?.flat && blow(v.fromArray(r.state.at), tool.at, tool.yaw, tool.top).hit) tool.body = true // it lies on them too
      if (was === 'hover' && tool.phase === 'lock' && mine) table.lock(k.n, [tool.at.x, tool.top, tool.at.z])
    }}
  })
  const NONE = new V(), MISS = {hit: false, saved: false, close: false}
  // The swatter lays its mark on the table only while it hovers, so it hovers for no time at all.
  function drape(at) { const {phase, t} = tool; tool.phase = 'hover'; tool.t = 0; tool.update(0, at, NONE, true, {}); tool.phase = phase; tool.t = t }
  for (const f of own.flies) { f.alive = false; f.g.visible = false }
  // The browser may keep a page somebody has left, connection and all. Without this their spider would sit there, frozen.
  addEventListener('pagehide', () => wire.leave())
  wire.connect()
  return {step, flies, swatter, table, wire, rivals, run, get me() { return me }, get status() { return status }}
}
