// The camera in play. The hand turns it one to one. Everything it does by itself is a slow spring with a
// speed limit, because a picture that swings on its own makes people sick. It stays on the animal's side of
// things: it looks a moment ahead and starts over an edge before the animal does, and when something solid
// still comes between them it slides in, along the line it is looking down. Only what is thin, like the side
// of a cup, is ever made see-through: a loaf or a board has nothing inside, so the lens never goes in there.
import * as T from 'three'
const V = T.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
export const TURN = 1.1, TILT = .9, HURRY = 1.35 // the fastest it ever turns by itself, rad/s, and how many times faster if it has lost sight of the animal
const TIGHT = .03, HEAD = .012, AHEAD = .32, THIN = .0065, KEEP = .19, GLIDE = .26, BEND = .5, WALL = .008, NEAREST = .016, RUSH = .22, SKIN = .0035, CLEAR = .0038, FRAME = .3, EASE = .4, SLIDE = .3 // never closer than this; air behind the lens; how far ahead it looks, s; half of what it sees past, m; how far off its place in the picture the animal may slide, rad; the fastest the lens slides, m/s, and bends toward it, rad/s; the thickest thing it sees through, the closest it is ever pushed, how fast at most, m/s, the air it keeps before a solid one and all around itself, m; how far from the middle of the picture the animal should ever get, rad, how fast it is brought back, rad/s, and how fast the lens slides around what it bumps into, m/s
// Other places to look from, as turns away from the wanted one, nearest first.
const PLACES = [[0, 0], [0, .45], [.55, .1], [-.55, .1], [.6, .6], [-.6, .6], [0, -.5], [1.15, .2], [-1.15, .2], [0, 1], [1.8, .3], [-1.8, .3], [2.5, .4], [-2.5, .4], [Math.PI, .3]]

// A critically damped spring that cannot go faster than `most`.
export function spring(s, to, time, most, dt) {
  if (dt <= 0) return s.x
  const w = 2 / time, x = w * dt, k = 1 / (1 + x + .48 * x * x + .235 * x * x * x), far = clamp(s.x - to, -most * time, most * time), goal = s.x - far, t = (s.v + w * far) * dt
  s.v = (s.v - w * t) * k; s.x = goal + (far + t) * k
  return s.x
}

export function createView(bvh) {
  const ray = new T.Ray(), dir = new V(), d = new V(), tmp = new V(), side = new V(), up = new V(0, 1, 0), want = new V(), next = new V(), lie = new V(), over = new V(), hit = {point: new V()}, pos0 = new V()
  const s = {pos: new V(), look: new V(), focus: new V(), dir: new V(0, .3, 1), turn: {x: 0, v: 0}, tilt: {x: 0, v: 0}, arm: 0, pull: 0, rise: .01, slip: new V(), bow: new V(), aim: new V(), push: new V(), stuck: 0, place: 0, bad: 0, good: 0, hidden: 0, lost: 0, rush: 0, cut: 0, fresh: true}
  const cast = (from, to, far) => { ray.origin.copy(from); ray.direction.copy(to); const h = bvh.raycastFirst(ray, T.DoubleSide); return h && h.distance < far ? h.distance : far }
  const point = (yaw, pitch, out) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
  // Free on both sides, or above and below: it is only a stick.
  const past = (from, to, far) => {
    d.set(-to.z, 0, to.x).normalize(); over.crossVectors(to, d)
    for (const v of [d, over]) { let clear = 0; for (const k of [-1, 1]) { edge.copy(to).multiplyScalar(far).addScaledVector(v, k * THIN); const l = edge.length(); if (cast(from, edge.divideScalar(l), l) >= l) clear++ } if (clear === 2) return true }
    return false
  }
  const edge = new V(), out = new V(), lens = new V()
  // Where does something too thick to see through begin, on the way from `from`? Thin walls are passed over.
  const thick = (from, to, far) => {
    ray.origin.copy(from); ray.direction.copy(to); let into = -1
    if (!bvh.raycastFirst(ray, T.DoubleSide, 0, far)) return far
    for (const h of bvh.raycast(ray, T.DoubleSide, 0, far).sort((p, q) => p.distance - q.distance)) { if (h.face.normal.dot(to) < 0) { if (into < 0) into = h.distance } else if (into >= 0) { if (h.distance - into > WALL) return into; into = -1 } }
    return into >= 0 ? into : far
  }
  // In the middle of something, a look around meets the back of its skin. Then the nearest way out is taken.
  const AROUND = [new V(.12, .98, .16).normalize(), new V(-.7, .5, .51).normalize(), new V(.62, .43, -.66).normalize()], gap = new V()
  const inside = p => { let n = 0; ray.origin.copy(p); for (const v of AROUND) { ray.direction.copy(v); const h = bvh.raycastFirst(ray, T.DoubleSide); if (h && h.face.normal.dot(v) > 0) n++ } return n > 1 }
  const free = p => {
    for (let i = 0; i < 3; i++) {
      const within = inside(p); if (!within && !(bvh.closestPointToPoint(p, hit, 0, CLEAR)?.distance < CLEAR)) return // it may also hand back something further off
      if (within) bvh.closestPointToPoint(p, hit); gap.subVectors(p, hit.point); if (within) gap.negate(); if (gap.lengthSq() < 1e-10) gap.copy(up)
      p.copy(hit.point).addScaledVector(gap.normalize(), CLEAR + 1e-5)
    }
  }
  const go = new V(), toward = (v, to, part, most) => { go.subVectors(to, v).multiplyScalar(part); v.add(go.clampLength(0, most)) }
  // Would the animal be in plain sight from there?
  const sees = (o, arm) => {
    lens.copy(s.focus).addScaledVector(out, o).addScaledVector(s.dir, arm)
    for (const from of [pos0, next]) { edge.subVectors(lens, from); const l = edge.length(); edge.divideScalar(l); if (cast(from, edge, l + HEAD * .5) < l + HEAD * .5) return false }
    return true
  }
  s.reset = () => { s.fresh = true; s.pull = 0; s.slip.set(0, 0, 0); s.bow.set(0, 0, 0); s.aim.set(0, 0, 0); s.push.set(0, 0, 0); s.stuck = 0; s.place = 0; s.turn.x = s.turn.v = s.tilt.x = s.tilt.v = s.bad = s.good = s.lost = s.hidden = s.rush = s.cut = 0 }
  s.step = (dt, {pos, normal, vel = null, yaw, pitch, dist, low = 0, quick = 0}) => {
    // Where it will be in a moment, and which way is up there.
    next.copy(pos); lie.copy(normal); pos0.copy(pos).addScaledVector(normal, .002)
    if (vel && vel.lengthSq() > 1e-4) {
      next.addScaledVector(vel, AHEAD); bvh.closestPointToPoint(next, hit); tmp.subVectors(next, hit.point); const l = tmp.length(), ride = d.subVectors(pos, bvh.closestPointToPoint(pos, hit).point).length()
      if (l > 1e-5) { tmp.divideScalar(l); if (tmp.dot(normal) < -.2) tmp.negate(); lie.addScaledVector(tmp, 1.2).normalize(); bvh.closestPointToPoint(next, hit); next.copy(hit.point).addScaledVector(tmp, ride) }
    }
    // The side the animal is on changes at once at an edge. The view takes its time over it.
    if (s.fresh) up.copy(lie); else up.lerp(lie, 1 - Math.exp(-dt * 6))
    side.copy(up).multiplyScalar(.6); side.y += .4; if (side.lengthSq() < .01) side.y += .2; side.normalize()
    const lift = Math.min((.011 + dist * .07) * (1 - low) * (s.fresh ? 1 : clamp(s.arm / dist, .35, 1)), // the closer, the lower: it stays in the picture
      Math.max(.001, cast(pos, side, .05) - .006)); s.rise += (lift - s.rise) * (1 - Math.exp(-dt * (lift < s.rise ? 9 : 3))); if (s.fresh) s.rise = lift
    want.copy(pos).addScaledVector(side, s.rise)
    tmp.subVectors(want, pos); const off = tmp.length(); if (off > 1e-5) { tmp.divideScalar(off); const free = cast(pos, tmp, off + .003); if (free < off + .003) want.copy(pos).addScaledVector(tmp, Math.max(0, free - .004)) }
    if (s.fresh || s.focus.distanceTo(want) > .12) s.focus.copy(want); else s.focus.lerp(want, 1 - Math.exp(-dt * (11 + 22 * quick)))
    // On a wall or an underside the open side is where the surface faces.
    // Going down the far side of something, it looks over the top in good time.
    point(yaw, pitch, dir); const away = Math.max(0, -up.x * Math.sin(yaw) - up.z * Math.cos(yaw)); dir.y += away * 1.3; const lean = clamp(1.15 - up.y * 1.25, 0, 1.5); dir.addScaledVector(up, lean)
    const flat = Math.hypot(dir.x, dir.z), size = dir.length()
    let aside = wrap(yaw + s.turn.x), high = pitch + s.tilt.x
    if (size > .15) { high = clamp(Math.asin(clamp(dir.y / size, -1, 1)), -1.25, 1.3); if (flat / size > .22) aside = Math.atan2(dir.x, dir.z); else aside = yaw + s.turn.x - PLACES[s.place][0] }
    const reach = dist + HEAD, open = i => { const [y, p] = PLACES[i]; point(aside + y, clamp(high + p, -1.3, 1.35), d); return Math.min(cast(s.focus, d, reach), cast(pos, d, reach), cast(next, d, reach)) / reach }
    const now = open(s.place)
    s.bad = now < .6 ? s.bad + dt * (now < .35 ? 2.5 : 1) : 0
    if (s.place) { s.good = open(0) > .92 ? s.good + dt : 0; if (s.good > .9) { s.place = 0; s.good = s.bad = 0 } }
    if (s.bad > .12 || s.fresh) {
      let best = s.fresh ? now : Math.max(now * 1.3, .25), at = s.place
      PLACES.forEach(([y, p], i) => { const v = open(i) * (1 - .1 * Math.hypot(wrap(aside + y - yaw - s.turn.x), high + p - pitch - s.tilt.x)); if (v > best) { best = v; at = i } })
      s.place = at; s.bad = 0
    }
    // The short way round, from where the view is now.
    const [y, p] = PLACES[s.place], turn = s.turn.x + wrap(aside + y - yaw - s.turn.x), tilt = clamp(high + p, -1.3, 1.35) - pitch
    if (s.fresh) { s.turn.x = turn; s.tilt.x = tilt; s.turn.v = s.tilt.v = 0 } else { s.rush += ((s.hidden > 0 ? 1 : 0) - s.rush) * (1 - Math.exp(-dt * 6)); const k = 1 + (HURRY - 1) * s.rush; spring(s.turn, turn, .5 / k, TURN * k, dt); spring(s.tilt, tilt, .5 / k, TILT * k, dt) }
    if (Math.abs(s.turn.x) > Math.PI * 2) s.turn.x -= Math.sign(s.turn.x) * Math.PI * 2
    point(yaw + s.turn.x, clamp(pitch + s.tilt.x, -1.35, 1.4), s.dir)
    // Something solid in between: peek round it. The lens slides toward the side the animal is on, and in,
    // while it goes on looking nearly the same way: it bends down toward the animal in its own time, and it
    // never slides further than the picture reaches.
    out.copy(lie).addScaledVector(s.dir, -lie.dot(s.dir)); if (out.lengthSq() < .01) out.set(0, 1, 0).addScaledVector(s.dir, -s.dir.y); out.normalize()
    let arm = dist, slip = 0
    if (!sees(0, dist) && !past(pos, s.dir, reach)) {
      let least = Infinity; arm = TIGHT
      for (const near of [1, .75, .56, .42]) for (let k = 0; k < 6; k++) { const o = k * .17 * near * dist, cost = (1 - near) * 1.1 + k * .17; if (cost >= least) break; if (sees(o, near * dist)) { least = cost; arm = near * dist; slip = o; break } }
    }
    const bend = Math.max(0, Math.atan2(slip, arm) - KEEP * .5), blend = k => s.fresh ? 1 : 1 - Math.exp(-dt * k)
    const held = s.arm; s.arm += s.fresh ? arm - s.arm : clamp((arm - s.arm) * blend(arm > s.arm ? 1.8 : 12), -GLIDE * dt, GLIDE * dt)
    toward(s.bow, tmp.copy(out).multiplyScalar(-Math.tan(bend)), blend(7), s.fresh ? 9 : BEND * dt)
    toward(s.slip, tmp.copy(out).multiplyScalar(clamp(slip, 0, s.arm * (KEEP + Math.max(0, -s.bow.dot(out))))), blend(slip * slip > s.slip.lengthSq() ? 12 : 2.5), s.fresh ? 9 : GLIDE * dt)
    s.pos.copy(s.focus).add(s.slip).addScaledVector(s.dir, s.arm); s.look.copy(s.pos).addScaledVector(s.dir, -s.arm).addScaledVector(s.bow, s.arm); s.look.y += .055 * s.arm
    // Something thin between the lens and the animal? Look through it. Something solid? Stay in front of it.
    // Pulling in and moving in share one speed limit.
    tmp.subVectors(s.pos, pos0); let far = tmp.length(); tmp.divideScalar(far); const wall = thick(pos0, tmp, far + SKIN)
    const back = clamp(far + SKIN - wall, 0, Math.max(0, far - NEAREST)); s.pull += s.fresh ? back - s.pull : clamp((back - s.pull) * blend(back > s.pull ? 40 : 5), -.25 * dt, Math.max(.04 * dt, RUSH * dt - Math.max(0, held - s.arm)))
    const pull = Math.min(s.pull, Math.max(0, far - NEAREST)); s.pos.addScaledVector(tmp, -pull); s.look.addScaledVector(tmp, -pull)
    // Where the way out changes sides it slides around the corner instead of hopping across. For a moment only.
    lens.copy(s.pos); free(s.pos); tmp.subVectors(s.pos, lens); s.stuck = !s.fresh && tmp.distanceTo(s.push) > SLIDE * dt ? s.stuck + dt : 0
    if (s.stuck && s.stuck < .3) { toward(s.push, tmp, 1, SLIDE * dt); s.pos.copy(lens).add(s.push); free(s.pos) }
    s.push.subVectors(s.pos, lens); s.look.add(s.push)
    tmp.subVectors(s.pos, pos0); far = tmp.length(); tmp.divideScalar(far); const seen = cast(pos0, tmp, far) >= far
    // Pushed that close, it has to look more straight at the animal to keep it in the picture. Never in a hurry.
    lens.subVectors(s.look, s.pos); const deep = lens.length(); lens.divideScalar(deep); edge.copy(tmp).negate(); const wide = lens.angleTo(edge)
    out.set(0, 0, 0); if (wide > FRAME) out.copy(lens).lerp(edge, (wide - FRAME) / wide).normalize().sub(lens)
    toward(s.aim, out, blend(9), s.fresh ? 9 : EASE * dt); s.look.copy(s.pos).addScaledVector(lens.add(s.aim).normalize(), deep)
    s.lost = seen ? 0 : s.lost + dt; s.hidden = s.lost > .05 && wall >= far ? .12 : Math.max(0, s.hidden - dt) // a blink of it is not worth a hole
    s.cut += ((s.hidden > 0 ? 1 : 0) - s.cut) * (1 - Math.exp(-dt * (s.hidden > 0 ? 22 : wall < far ? 40 : 6)))
    s.fresh = false
  }
  return s
}
