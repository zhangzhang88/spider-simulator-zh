// What the spider does while a page of the notebook is open, so that the fact on it can be seen happening, and how
// it looks around when nobody tells it what to look at. Everything here follows a clock, so it always eases in and out.
import * as T from 'three'
const V = T.Vector3, {lerp, smoothstep, damp} = T.MathUtils
const noise = n => { const x = Math.sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x) }

// Jumping spiders do not sway their heads. They look at one thing, keep still, and snap round to the next.
const look = {t: 0, n: 0, x: 0, y: 0}
export function glance(dt, out) {
  if ((look.t -= dt) < 0) { look.n++; look.t = .5 + 2.3 * noise(look.n) ** 2; const home = noise(look.n + .3) < .35; look.x = home ? 0 : noise(look.n + .5) * 2 - 1; look.y = home ? 0 : noise(look.n + .7) * 2 - 1 }
  return out.set(look.x, look.y)
}

// The big eyes. The lens is part of the head and cannot turn. A long tube hangs behind it with a narrow, bent strip of
// light cells at the end, and six muscles swing and twist that tube [Land 1969]: side to side every 1 to 2 seconds,
// a slow twist of about 50 degrees every 5 to 15 seconds, and quick jumps to something new in between.
const LONG = 5.2
export function createTubes(head) {
  const glass = tint => new T.ShaderMaterial({transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, uniforms: {k: {value: 0}, tint: {value: new T.Color(tint)}},
    vertexShader: 'varying vec3 vN,vE;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vE=-p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform float k;uniform vec3 tint;varying vec3 vN,vE;void main(){float f=1.-abs(dot(normalize(vN),normalize(vE)));gl_FragColor=vec4(tint*(.55+f*1.1),k*(.16+.62*f*f));}'})
  const wall = glass(0xffb060), cells = glass(0x9dffb8); cells.fragmentShader = 'uniform float k;uniform vec3 tint;void main(){gl_FragColor=vec4(tint*1.5,k*.95);}'
  const pts = [[1.28, 0], [1.2, .7], [.95, 1.9], [.72, 3.2], [.62, 4.4], [.6, LONG]].map(p => new T.Vector2(...p)), tube = new T.LatheGeometry(new T.SplineCurve(pts).getPoints(20), 28).rotateX(-Math.PI / 2)
  // The strip is bent like a boomerang.
  const bent = side => new T.TubeGeometry(new T.CatmullRomCurve3([[-.16, .82], [.1, .42], [.2, 0], [.1, -.42], [-.16, -.82]].map(([x, y]) => new V(x * side, y, -LONG))), 24, .085, 8)
  const eyes = [1, -1].map(side => { const g = new T.Group(); g.position.set(1.7 * side, 1.05, 7.7); g.rotation.order = 'YXZ'; const a = new T.Mesh(tube, wall), b = new T.Mesh(bent(side), cells); a.renderOrder = 8; b.renderOrder = 9; g.add(a, b); head.add(g); return g })
  let shown = 0, time = 0
  return {
    // Returns where the strips are behind the lenses, which is what the eyes in the picture follow.
    update(dt, on, gaze) {
      shown = damp(shown, on ? 1 : 0, on ? 2.6 : 7, dt); if (shown < .004) shown = 0; wall.uniforms.k.value = cells.uniforms.k.value = shown; time += dt
      const n = Math.floor(time / 2.9), f = smoothstep(time / 2.9 - n, 0, .045), at = i => [(noise(i + 11.1) - .5) * .3, (noise(i + 17.7) - .5) * .2], a = at(n), b = at(n + 1)
      const yaw = lerp(a[0], b[0], f) + Math.sin(time * Math.PI * 2 / 1.45) * .11, pitch = lerp(a[1], b[1], f)
      for (const g of eyes) { g.visible = shown > 0; g.rotation.set(pitch, yaw, Math.sin(time * Math.PI * 2 / 8) * .44) }
      if (shown) gaze.lerp(gaze.clone().set(-Math.sin(yaw) * .75, Math.sin(pitch) * .75), shown)
    }
  }
}

// Turning to a page starts its story from the beginning. `out` is what the body is asked to do.
const ease = (t, from, to) => smoothstep(t, from, to)
const STORIES = {
  // The pressure goes and the legs fold; it comes back and they fill again.
  pump(t, o) { t %= 6.4; o.curl = ease(t, 1.2, 3) - ease(t, 4, 4.7) },
  // The back legs snap straight, about sixty times slower than a real one does it.
  push(t, o) { t %= 4.6; const back = 1 - ease(t, 3.1, 4); o.ready = o.crouch = ease(t, .2, .9) * (1 - ease(t, 1.5, 1.9)) ; o.reach = ease(t, 1.4, 2.6) ** 2 * back },
  // Legs drawn in, with a burst of twitches every so often.
  sleep(t, o) { o.curl = .62 * ease(t, .3, 2.6); const n = Math.floor(t / 4.2), f = t % 4.2; o.twitch = t > 3 ? ease(f, .3, .5) * (1 - ease(f, 1.2, 1.7)) * (.6 + .4 * noise(n)) : 0 },
  wave(t, o) { t %= 5; o.wave = t > .5 && t < 3.6 ? 1 : 0 }
}
let page = null, t = 0; const now = {curl: 0, reach: 0, twitch: 0, ready: 0, crouch: 0, wave: 0}, want = {...now}
export function story(id, dt) {
  if (id !== page) { page = id; t = 0 } t += dt; for (const k in want) want[k] = 0; STORIES[id]?.(t, want)
  for (const k in now) now[k] = k === 'wave' ? want[k] : damp(now[k], want[k], 14, dt); return now
}
