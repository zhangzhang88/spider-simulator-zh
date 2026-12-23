// Walks all over a table and scores the view: how long something stands between the lens and the animal,
// how often a hole has to be cut, how close it gets and how fast it turns. node tools/walks.mjs table.bin [view.js]
import fs from 'node:fs'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createPlayer} from '../src/player.js'
const [,, file, which = '../src/view.js', count = '260'] = process.argv, {createView} = await import(which)
const raw = fs.readFileSync(file), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), 3))
const bvh = new MeshBVH(g, {maxLeafTris: 8}), V = T.Vector3, nothing = new Proxy({}, {get: () => () => {}}), player = createPlayer(bvh, nothing), view = createView(bvh), W = new T.Vector2(0, 1)
let s = 7919; const r = () => (s = s * 16807 % 2147483647) / 2147483647, ray = new T.Ray(), a = new V(), eye = new V(), last = new V(), was = new V()
const SPOTS = {plate: [-.07, .32, .08], saucer: [-.4, .3, .06], saucer2: [.205, .13, .06], apple: [-.235, .17, .07], lemon: [.07, .157, .06], cake: [-.03, -.1, .15], spoon: [.1, .25, .1], lemon2: [.33, .29, .06], sugar: [.4, .05, .09], bowl: [-.67, .2, .12], basket: [.6, .28, .14]}
// How much solid stuff is there between two points? A cup is a thin wall, air, and a thin wall. A cutting board is 4 cm of wood.
const solid = (from, to) => { ray.origin.copy(from); ray.direction.subVectors(to, from); const l = ray.direction.length(); ray.direction.divideScalar(l); let most = 0, into = -1; for (const h of bvh.raycast(ray, T.DoubleSide).sort((p, q) => p.distance - q.distance)) { if (h.distance > l) break; if (h.face.normal.dot(ray.direction) < 0) { if (into < 0) into = h.distance } else if (into >= 0) { most = Math.max(most, h.distance - into); into = -1 } } return into >= 0 ? [Math.max(most, l - into), 1] : [most, 0] }
// The share of the picture that shows the inner side of something: rays from the lens that meet a back face
// first, past whatever the see-through hole has taken away. This is what a hollow cutting board looks like.
const px = new V(), axis = new V(), q0 = new V()
const inner = (view, spider) => {
  let n = 0, all = 0; axis.subVectors(spider, view.pos); const L2 = axis.lengthSq(), wide = view.cut > .02 ? view.cut * .045 : 0
  for (let y = -.8; y < .9; y += .4) for (let x = -.86; x < .9; x += .43) {
    all++; px.set(x, y, .5).unproject(lens).sub(view.pos).normalize(); ray.origin.copy(view.pos); ray.direction.copy(px)
    for (const h of bvh.raycast(ray, T.DoubleSide, .002, 3).sort((p, q) => p.distance - q.distance)) {
      if (wide) { q0.subVectors(h.point, view.pos); const t = q0.dot(axis) / L2, open = q0.addScaledVector(axis, -t).length() / (wide * Math.min(1, (1 - t) * 4)); if (t > 0 && t < .94 && open < 1) continue }
      if (h.face.normal.dot(px) > 0) n++; break
    }
  }
  return n / all
}
// How much of the body is behind something, of seven places on it, past the see-through hole? 0: all in sight.
const BODY = [[0, .003, .009], [0, .004, .003], [0, .005, -.007], [0, .002, -.012], [.007, .001, .001], [-.007, .001, .001], [0, .001, 0]], spot = new V(), across = new V()
const veiled = (view, player) => {
  let n = 0; axis.subVectors(player.pos, view.pos); const L2 = axis.lengthSq(), wide = view.cut > .02 ? view.cut * .045 : 0; across.crossVectors(player.up, player.forward)
  for (const [x, y, z] of BODY) {
    spot.copy(player.pos).addScaledVector(across, x).addScaledVector(player.up, y).addScaledVector(player.forward, z); ray.origin.copy(view.pos); ray.direction.subVectors(spot, view.pos); const l = ray.direction.length(); ray.direction.divideScalar(l)
    for (const h of bvh.raycast(ray, T.DoubleSide, 0, l - .0015)) { q0.subVectors(h.point, view.pos); const t = q0.dot(axis) / L2, open = wide ? q0.addScaledVector(axis, -t).length() / (wide * Math.min(1, (1 - t) * 4)) : 9; if (t < .94 && open < 1) continue; n++; break }
  }
  return n / BODY.length
}
const picked = Object.keys(SPOTS).filter(n => !process.env.ONLY || process.env.ONLY.split(',').includes(n))
if (!picked.length) { console.error('ONLY takes any of: ' + Object.keys(SPOTS).join(', ')); process.exit(1) }
const all = [], cost = [], lens = new T.PerspectiveCamera(60, 16 / 9, .001, 9), seat = new V()
for (let k = 0; k < +count; k++) {
  const name = picked[k % picked.length], [x, z, R] = SPOTS[name], q = r() * 6.28, d = r() * R; let yaw = r() * 6.28
  ray.origin.set(x + Math.sin(q) * d, .5, z + Math.cos(q) * d); ray.direction.set(0, -1, 0); const h = bvh.raycastFirst(ray, T.DoubleSide); if (!h || Math.abs(h.face.normal.y) < .3) continue
  if (process.env.SLOW) { if (globalThis.t9 && performance.now() - t9 > 400) console.error('slow walk', k - 1, Math.round(performance.now() - t9), 'ms'); globalThis.t9 = performance.now() }
  player.reset(); player.pos.copy(h.point); player.pos.y += .0055; player.vel.set(0, 0, 0); view.reset()
  for (let i = -20; i < 240; i++) {
    let by = 0; if (i > 0 && i % 50 === 0) by = (r() - .5) * .9; yaw += by
    const t1 = performance.now(); player.update(1 / 60, i < 0 ? new T.Vector2() : W, yaw + (i < 0 ? 0 : view.turn.x)); if (process.env.SLOW && (!isFinite(player.pos.x) || performance.now() - t1 > 60)) { console.error('step', name, k, i, performance.now() - t1, player.mode, player.pos.toArray(), player.vel.toArray(), !!player.climb); if (!isFinite(player.pos.x)) process.exit(1) } const t0 = performance.now(); view.step(1 / 60, {pos: player.pos, normal: player.mode === 'ground' ? player.climb?.normal || player.up : new V(0, 1, 0), vel: player.mode === 'ground' ? player.vel : null, yaw, pitch: .24, dist: .072}); cost.push(performance.now() - t0)
    eye.subVectors(view.look, view.pos).normalize(); if (i > 0) {
      a.copy(player.pos).addScaledVector(player.up, .002); ray.origin.copy(a); ray.direction.subVectors(view.pos, a); const l = ray.direction.length(); ray.direction.divideScalar(l); const hit = bvh.raycastFirst(ray, T.DoubleSide)
      lens.position.copy(view.pos); lens.lookAt(view.look); lens.updateMatrixWorld(); seat.copy(player.pos).project(lens)
      const [thick, within] = solid(a, view.pos)
      const bare = i % 4 ? 0 : inner(view, player.pos)
      all.push({solid: thick > .009 ? 1 : 0, veil: veiled(view, player), by, walk: k, bare, at: player.pos.toArray(), eye: view.pos.toArray(), within, hollow: view.cut > .15 && thick > .009 || within ? 1 : 0, climb: !!player.climb, high: player.pos.y, out: seat.z > 1 || Math.abs(seat.x) > .9 || Math.abs(seat.y) > .9 ? 1 : 0, up: player.up.y, gap: hit ? hit.distance : 9, arm: view.arm, elev: Math.asin(-eye.y), away: player.up.x * Math.sin(yaw + view.turn.x) + player.up.z * Math.cos(yaw + view.turn.x), place: view.place, run: 0, name, blocked: hit && hit.distance < l - .0005 ? 1 : 0, cut: view.cut > .3 ? 1 : 0, turn: by || i % 50 < 2 ? 0 : eye.angleTo(last) * 60, move: view.pos.distanceTo(was) * 60, near: view.pos.distanceTo(player.pos)})
    }
    last.copy(eye); was.copy(view.pos)
  }
}
if (!all.length) { console.error('No walks: nothing to stand on at any of the spots.'); process.exit(1) }
cost.sort((x, y) => x - y); console.log('ms per frame: middle', cost[cost.length >> 1].toFixed(3), ' slowest 1%', cost[Math.floor(cost.length * .99)].toFixed(3))
const mean = (key, L) => (100 * L.reduce((n, e) => n + e[key], 0) / L.length).toFixed(1) + '%', at = (key, p) => all.map(e => e[key]).sort((x, y) => x - y)[Math.floor(all.length * p)].toFixed(3)
console.log({seconds: Math.round(all.length / 60), blocked: mean('blocked', all), outOfFrame: mean('out', all), insideSolid: mean('within', all), hollow: mean('hollow', all), cut: mean('cut', all), seesInside: (100 * all.filter((e, i) => e.bare > .12).length / all.filter(e => e.bare !== 0 || 1).length * 4).toFixed(1) + '%', near: [at('near', .01), at('near', .05), at('near', .25), at('near', .5)].join(' '), turn: [at('turn', .5), at('turn', .95), at('turn', .99), at('turn', .9995)].join(' '), move: [at('move', .5), at('move', .95), at('move', .99)].join(' ')})
for (const [what, L] of [['everywhere', all], ...picked.map(n => [n, all.filter(e => e.name === n)])]) if (L.length) console.log('half of it hidden:', what, (100 * L.filter(e => e.veil > .4).length / L.length).toFixed(1) + '%, some of it', (100 * L.filter(e => e.veil > 0).length / L.length).toFixed(1) + '%')
{ // How long does it stay hidden, once it is?
  const spells = []; let run = null
  for (const e of all) { if (e.veil > .4 && run?.walk === e.walk) { run.n++; run.solid += e.solid } else { if (run) spells.push(run); run = e.veil > .4 ? {walk: e.walk, name: e.name, n: 1, solid: e.solid, at: e.at, eye: e.eye, up: e.up} : null } }
  if (run) spells.push(run); const t = spells.map(e => e.n / 60).sort((x, y) => x - y), pick = p => (t[Math.floor(t.length * p)] || 0).toFixed(2)
  console.log('spells half hidden:', spells.length, ' seconds, middle', pick(.5), ' 90%', pick(.9), ' longest', pick(.9999))
  if (process.env.WHERE) for (const e of spells.sort((x, y) => y.n - x.n).slice(0, 12)) console.log(' ', e.name, (e.n / 60).toFixed(2), 's  behind something solid', Math.round(100 * e.solid / e.n) + '%', 'spider', e.at.map(x => x.toFixed(3)).join(), 'up', e.up.toFixed(2), 'lens', e.eye.map(x => x.toFixed(3)).join())
}
let hops = 0, prev = null; const far = []; for (const e of all) { const m = prev ? Math.hypot(...e.eye.map((x, i) => x - prev.eye[i])) : 0; if (prev && prev.walk === e.walk && !e.by && m > .012) { hops++; if (far.length < 8) far.push(`${e.name} ${(m * 1000).toFixed(0)} mm, spider ${e.at.map(x => x.toFixed(3))} up ${e.up.toFixed(1)} near ${prev.near.toFixed(3)}>${e.near.toFixed(3)}`) } prev = e }
console.log('hops over 12 mm:', hops, 'in', all.length, 'frames'); if (process.env.WHERE) console.log(far.join('\n'))
console.log('blocked/seen through/inside:', Object.keys(SPOTS).map(n => { const L = all.filter(e => e.name === n); return L.length ? `${n} ${mean('blocked', L)}/${mean('cut', L)}/${mean('within', L)}` : '' }).join('  '))
if (process.env.WHERE) { let n = 0, was = null; for (const e of all) { if (e.bare > .12 && !(was?.bare > .12) && n++ < 14) console.log(e.name, 'spider', e.at.map(x => x.toFixed(3)).join(), 'lens', e.eye.map(x => x.toFixed(3)).join(), 'share', e.bare.toFixed(2), 'cut', e.cut, 'near', e.near.toFixed(3), 'up', e.up.toFixed(2)); if (e.bare || e.name !== was?.name) was = e } }

if (process.env.WHY) {
  // How does it come to hang upside down?
  const how = {}; let last = null; for (const e of all) { if (last && last.name === e.name && last.up > -.3 && e.up <= -.3) { const k = e.name + (e.climb ? ' climb' : ' walk') + (last.high > .03 ? ' high' : ' low'); how[k] = (how[k] || 0) + 1 } last = e } console.log('turns under:', JSON.stringify(how))

  const B = all.filter(e => e.blocked), hist = (f, edges, L = B) => edges.map((e, i) => `${e}:${(100 * L.filter(x => f(x) >= e && f(x) < (edges[i + 1] ?? 99)).length / L.length).toFixed(0)}`).join(' ')
  console.log('up.y', hist(e => e.up, [-1, -.5, 0, .3, .6, .9])); console.log(' all', hist(e => e.up, [-1, -.5, 0, .3, .6, .9], all)); console.log('gap ', hist(e => e.gap, [0, .005, .01, .02, .03, .05])); console.log('arm ', hist(e => e.arm, [0, .027, .035, .05, .065])); console.log('elev', hist(e => e.elev, [-2, -.3, 0, .3, .6, .9, 1.2])); console.log('away', hist(e => e.away, [-1, -.6, -.2, .2, .6])); console.log('place', hist(e => e.place, [...Array(15).keys()]))
  let runs = [], n = 0; for (const e of all) { if (e.blocked) n++; else if (n) { runs.push(n); n = 0 } } runs.sort((a, b) => a - b); console.log('runs', runs.length, 'median', runs[runs.length >> 1], 'p90', runs[Math.floor(runs.length * .9)], 'share of time in runs over .5 s', (100 * runs.filter(x => x > 30).reduce((a, b) => a + b, 0) / runs.reduce((a, b) => a + b, 0)).toFixed(0) + '%')
}
