// Where the camera is on every screen: around the animal in the menu, at what a page of the notebook is about, and
// behind the animal in play. How it stays clear of things in play is worked out in view.js.
import {TURN, HURRY} from './view.js'
import * as T from 'three'
import {cutaway} from './light.js'
import {NOTES} from './notes.js'
import {RIDE} from './spider.js'

const V = T.Vector3, {clamp, lerp, smoothstep, damp} = T.MathUtils, UP = new V(0, 1, 0), wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const SIDES = [[0, 0], [0, .4], [.5, .1], [-.5, .1], [0, .8], [1, .2], [-1, .2], [1.6, .3], [-1.6, .3], [2.3, .4], [-2.3, .4], [3.1, .4], [0, 1.3]] // turns away from the wanted view of a page, nearest first

export function createCamera(camera, orbit) {
  const tmp = new V(), tmp2 = new V(), at = new V(), deep = new V(), ray = new T.Ray(), m4 = new T.Matrix4(), quat = new T.Quaternion()
  const cam = {yaw: 0, pitch: .24, dist: .1, pos: new V(), look: new V(), fov: 58, free: 0, near: .05, far: .06, open: 1, blend: 0, hold: 0, held: new T.Vector2()}
  // Distance straight out from the lens, which is what the blur is measured from.
  const depth = p => { camera.updateMatrixWorld(); return -deep.copy(p).applyMatrix4(camera.matrixWorldInverse).z }
  function focus(real, near, far, open) { const k = cam.set ? 12 : 1e3; cam.set = true; cam.near = damp(cam.near, Math.max(.006, near), k, real); cam.far = damp(cam.far, Math.max(.008, far), k, real); cam.open = damp(cam.open, open, k / 2, real) }
  // Round on an arc, so the lens never cuts through the animal at `centre`.
  function swing(to, k, centre) { tmp2.subVectors(cam.pos, centre); const far = tmp2.length(); cam.pos.lerp(to, k); const near = tmp2.subVectors(cam.pos, centre).length(), keep = lerp(far, to.distanceTo(centre), k); if (near < keep && near > 1e-5) cam.pos.copy(centre).addScaledVector(tmp2, keep / near) }

  // The hand turns it by dx and dy.
  cam.turn = (dx, dy, k) => { cam.yaw -= dx * k; cam.pitch = clamp(cam.pitch + dy * k, -.75, 1.25); cam.free = 1.6 }
  // Which way is forward for whoever holds the keys.
  cam.heading = () => cam.yaw + cam.hold
  // `step` is the time that passes in the game, `real` the time that passes in the room. `view` comes from view.js.
  cam.frame = (step, real, {game, player, spider, view, bvh, clock}) => {
    const dt = Math.max(step, real * .6)
    if (game.screen !== 'play' && game.screen !== 'over') cam.first = damp(cam.first || 0, 0, 9, real)
    const portrait = camera.aspect < 1, fly = player.mode !== 'ground'
    // A new screen glides into place. After that the view follows the hand exactly.
    cam.settle = Math.min(1, (cam.settle || 0) + real * .7); const glide = rate => lerp(1 - Math.exp(-real * rate), 1, smoothstep(cam.settle, .45, 1))
    if (game.screen !== 'play') orbit.step(real, -.2, 1.15, game.screen === 'menu' || game.screen === 'loading')
    if (game.screen === 'notes') {
      // The notebook: the camera walks around the animal to whatever the page is about.
      const [turn, height, away, z, y] = NOTES[game.note].shot, turned = Math.atan2(player.forward.x, player.forward.z) + turn + Math.sin(clock * .3) * .07 + orbit.yaw.x, d = away * .001 * (portrait ? 1.35 : 1.1) * (1 - orbit.zoom.x * .3), rise = Math.asin(clamp(height / Math.hypot(height, away), -1, 1)) + orbit.pitch.x
      at.copy(player.pos).addScaledVector(player.forward, z * .001); at.y += y * .001
      // Paused beside a plate, that place may be inside the plate. Then it looks from the nearest open side.
      const seat = (n, out) => { const a = turned + SIDES[n][0], b = Math.min(1.3, rise + SIDES[n][1]); return out.set(at.x + Math.sin(a) * Math.cos(b) * d, Math.max(player.pos.y - RIDE * .001 + .003, at.y + Math.sin(b) * d), at.z + Math.cos(a) * Math.cos(b) * d) }
      const clear = n => { ray.origin.copy(player.pos).addScaledVector(player.up, .002); ray.direction.subVectors(seat(n, tmp), ray.origin); const l = ray.direction.length(); ray.direction.divideScalar(l); const h = bvh.raycastFirst(ray, T.DoubleSide); return h ? Math.min(1, h.distance / (l + .004)) : 1 }
      if (clear(cam.side || 0) < 1) { let best = 0; for (let n = 0; n < SIDES.length && best < 1; n++) { const v = clear(n); if (v > best) { best = v; cam.side = n } } }
      const open = clear(cam.side || 0); seat(cam.side || 0, tmp); if (open < 1) tmp.sub(at).multiplyScalar(Math.max(.4, open * .92)).add(at)
      const k = glide(4.2)
      swing(tmp, k, player.pos)
      tmp.subVectors(at, cam.pos).normalize(); tmp2.set(-tmp.z, 0, tmp.x); tmp.copy(at).addScaledVector(tmp2, portrait ? 0 : -d * .26); if (portrait) tmp.y -= d * .22
      cam.look.lerp(tmp, k); camera.position.copy(cam.pos); camera.lookAt(cam.look); cam.fov = damp(cam.fov, portrait ? 52 : 40, 5, real); focus(real, depth(at) - .005, depth(at) + .003, 1); cam.blend = 0
    } else if (game.screen === 'menu' || game.screen === 'loading') {
      // Portrait shot: the spider looks at whoever is holding the screen, who can turn it around.
      const t = clock * .16, calm = 1 - smoothstep(Math.abs(orbit.yaw.x) + Math.abs(orbit.pitch.x), .1, .7), a = Math.atan2(player.forward.x, player.forward.z) + .1 + Math.sin(t) * .1 * calm + orbit.yaw.x
      const want = lerp(portrait ? .064 : .05 + Math.sin(t * .7) * .003 * calm, portrait ? .042 : .031, orbit.zoom.x), floor = player.pos.y - RIDE * .001 + .003
      at.copy(player.pos).addScaledVector(player.up, .001); const rise = Math.max(.08 + Math.sin(t * 1.3) * .03 * calm + orbit.pitch.x, -Math.asin(clamp((at.y - floor) / want, 0, 1)))
      tmp2.set(Math.sin(a) * Math.cos(rise), Math.sin(rise), Math.cos(a) * Math.cos(rise))
      // Come closer where the fruit is in the way.
      ray.origin.copy(at); ray.direction.copy(tmp2); const wall = bvh.raycastFirst(ray, T.DoubleSide), d = cam.reach = Math.min(damp(cam.reach || want, want, 4, real), wall ? Math.max(.02, wall.distance - .006) : want)
      tmp.copy(at).addScaledVector(tmp2, d)
      // Coming back from the notebook the camera glides, on an arc that never passes through the animal.
      const k = cam.home ? glide(5) : 1; if (!cam.home) cam.settle = 1; cam.home = true; swing(tmp, k, player.pos)
      const aside = portrait ? 0 : d * .21; tmp.set(at.x - Math.cos(a) * aside, at.y - (portrait ? d * .2 : 0), at.z + Math.sin(a) * aside)
      cam.look.lerp(tmp, k); camera.position.copy(cam.pos); camera.lookAt(cam.look); cam.fov = k < 1 ? damp(cam.fov, portrait ? 52 : 38, 5, real) : portrait ? 52 : 38
      // From the front the eyes are sharp. From anywhere else, all of it.
      tmp.set(0, 1.05, 8.9).applyMatrix4(spider.head.matrixWorld); const eyes = depth(tmp), whole = depth(player.pos); focus(real, lerp(whole - .014, eyes - .004, calm), lerp(whole + .013, eyes + .005, calm), lerp(.8, 1.35, calm)); cam.blend = 0
    } else {
      cam.blend = Math.min(1, cam.blend + real * .85); const ease = 1 - Math.pow(1 - cam.blend, 4)
      cam.free = Math.max(0, cam.free - real); if (game.screen === 'over') cam.yaw += real * .1
      // Left alone, the view drifts in behind the direction of travel. It waits until that is clearly somewhere else.
      // On its thread it is seen from outside the table, a little from the side, which is also the way back.
      cam.round = damp(cam.round || 0, player.rope && !cam.free ? clamp(wrap(Math.atan2(player.rope.w.x, player.rope.w.z) + .5 - cam.yaw) * 4, -TURN * HURRY, TURN * HURRY) : 0, 9, real); cam.yaw += cam.round * real
      const h = Math.hypot(player.vel.x, player.vel.z), off = wrap(Math.atan2(-player.vel.x, -player.vel.z) - cam.yaw), lost = cam.free === 0 && !game.over && !player.charging && !fly && h > .05 && player.up.y > .75
      cam.lost = lost && Math.abs(off) < 2.3 && Math.abs(off) > (cam.lost ? .12 : .6)
      cam.drift = damp(cam.drift || 0, cam.lost ? clamp(off * .9, -.6, .6) : 0, 2.5, real); cam.yaw += cam.drift * real
      if (lost) cam.pitch = damp(cam.pitch, .27, .35, real)
      const speed = player.leaping ? 0 : player.vel.length(), struck = game.over > .9 && game.reason === 'swat', want = .072 * (portrait ? 1.35 : 1) * (struck ? .68 : game.over && game.reason !== 'swat' ? .75 : 1)
      // Once the swatter is gone the view rises to look at what is left.
      if (struck) cam.pitch = damp(cam.pitch, .72, 1.5, real)
      cam.dist = damp(cam.dist, want, 1.6, real)
      // Caught by its thread it moves faster than at any other time.
      cam.quick = damp(cam.quick || 0, player.rope || player.mode === 'air' && player.pos.y < -.03 ? 1 : 0, 14, real)
      view.step(real, {pos: player.pos, normal: player.mode === 'ground' ? player.climb?.normal || player.up : UP, vel: player.mode === 'ground' ? player.vel : null, yaw: cam.yaw + orbit.yaw.x, pitch: clamp(cam.pitch + orbit.pitch.x, -.75, 1.35), dist: cam.dist, low: struck ? .9 : 0, quick: cam.quick})
      cam.pos.copy(view.pos); cam.look.copy(view.look); cam.cut = cam.first ? 0 : view.cut
      cam.sink = damp(cam.sink || 0, portrait && game.screen !== 'play' ? game.screen === 'pause' ? .06 : struck ? .057 : .046 : 0, 3, real); cam.look.y -= cam.sink // clear of the results
      const k = ease; camera.position.lerpVectors(camera.position, cam.pos, k < 1 ? k * .14 + (k > .97 ? .86 : 0) : 1)
      tmp2.copy(cam.look); if (k < 1) tmp2.lerp(player.pos, 1 - k); camera.lookAt(tmp2)
      // Through its eyes.
      cam.first = damp(cam.first || 0, game.look && (game.facing || cam.first > .5) && !game.over && game.screen === 'play' ? 1 : 0, 9, real)
      if (cam.first > .002) {
        const e = smoothstep(cam.first, 0, 1); tmp.set(0, 2.2, 9.6).applyMatrix4(spider.root.matrixWorld); camera.position.lerp(tmp, e)
        tmp2.set(-Math.sin(cam.yaw), -Math.sin(Math.max(-.6, cam.pitch - .2)), -Math.cos(cam.yaw)).addScaledVector(player.up, -Math.max(0, 1 - Math.abs(player.up.y)) * .2); m4.lookAt(tmp, tmp.clone().add(tmp2), UP); camera.quaternion.slerp(quat.setFromRotationMatrix(m4), e)
      }
      if (game.shake > .001) { const s = game.shake * game.shake * .007; camera.rotateX(Math.sin(clock * 47) * s); camera.rotateY(Math.sin(clock * 39 + 2) * s * .6); game.shake *= Math.exp(-real * 6) }
      cam.fov = damp(cam.fov, (portrait ? 74 : 60) + clamp(speed - .25, 0, 1.4) * 4 - (cam.first || 0) * 14, 5, dt);
      // Hold the hunter sharp, and the hunted with it.
      const own = depth(player.pos), prey = game.prey?.alive ? depth(game.prey.pos) : 0, first = (cam.first || 0) > .5
      if (first) focus(real, .04, .5, .8); else focus(real, own - .008, Math.max(own, prey < .3 ? prey : 0) + .006, lerp(.95, .7, clamp(cam.dist * 8 - .5, 0, 1)))
    }
    if (Math.abs(camera.fov - cam.fov) > .01) { camera.fov = cam.fov; camera.updateProjectionMatrix() }
    camera.updateMatrixWorld()
    if (game.screen !== 'play' && game.screen !== 'over') cam.cut = 0
    tmp.copy(player.pos).applyMatrix4(camera.matrixWorldInverse); cutaway.value.set(tmp.x, tmp.y, tmp.z, cam.cut > .02 ? cam.cut * .045 : 0)
  }
  return cam
}
