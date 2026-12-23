// Small things in the air: dust in the beams, crumbs under the swatter and the dots of a leap.
import * as T from 'three'
import {G} from './player.js'
import {screen as hairScreen} from './hair.js'

const V = T.Vector3, {lerp, damp} = T.MathUtils
// Dust. It shows only where the sun reaches, read from the shadow map.
export function createDust(scene) {
  const n = 700, p = new Float32Array(n * 3), k = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) { p.set([(Math.random() - .5) * 2, Math.random() * .75, (Math.random() - .5) * 1.3], i * 3); k.set([Math.random() * 6.28, .4 + Math.random()], i * 2) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('k', new T.BufferAttribute(k, 2))
  const m = new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: {time: {value: 0}, open: {value: 1}, screen: hairScreen, map: {value: null}, matrix: {value: new T.Matrix4()}}, vertexShader: `#include <packing>
    attribute vec2 k;uniform float time,open;uniform vec2 screen;uniform sampler2D map;uniform mat4 matrix;varying float vL;
    void main(){vec3 p=position+vec3(sin(time*.21*k.y+k.x),sin(time*.17+k.x*3.)*.6,cos(time*.19*k.y+k.x*2.))*.035;vec4 s=matrix*vec4(p,1.);s.xyz/=s.w;vL=mix(1.,step(s.z-.001,unpackRGBAToDepth(texture2D(map,s.xy))),open);
    vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(.00042*k.y*projectionMatrix[1][1]*screen.y/-v.z,1.2,26.);vL*=min(1.,.03/-v.z+.3)*smoothstep(.01,.04,-v.z);}`,
    fragmentShader: 'varying float vL;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(2.4,1.8,1.15)*smoothstep(.5,.1,d)*vL,1.);}'})
  const o = new T.Points(g, m); o.frustumCulled = false; scene.add(o); return m.uniforms
}
// Crumbs, thrown out where the swatter lands.
export function createCrumbs(scene) {
  const n = 90, geo = new T.IcosahedronGeometry(1, 0), mat = new T.MeshStandardMaterial({color: 0x9a5f2c, roughness: .9}), mesh = new T.InstancedMesh(geo, mat, n), list = []
  mesh.castShadow = true; mesh.frustumCulled = false; mesh.count = n; scene.add(mesh)
  for (let i = 0; i < n; i++) list.push({p: new V(0, -9, 0), v: new V(), s: 0, r: Math.random() * 6})
  const m = new T.Matrix4(), q = new T.Quaternion(), s = new V()
  return {burst(at, floor, amount = 60, power = 1) { let k = 0; for (const c of list) { if (k >= amount) break; if (c.s > .0002) continue; k++; const a = Math.random() * 6.28, r = .035 + Math.random() * .03; c.p.set(at.x + Math.cos(a) * r, floor + .003, at.z + Math.sin(a) * r); c.v.set(Math.cos(a) * (.1 + Math.random() * .35), .15 + Math.random() * .5, Math.sin(a) * (.1 + Math.random() * .35)).multiplyScalar(power); c.s = .0006 + Math.random() * .0016; c.f = floor } },
    update(dt) { for (let i = 0; i < n; i++) { const c = list[i]; if (c.s > .0001) { c.v.y -= 2.4 * dt; c.p.addScaledVector(c.v, dt); if (c.p.y < c.f + c.s) { c.p.y = c.f + c.s; c.v.y *= -.35; c.v.x *= .7; c.v.z *= .7 } c.s *= Math.exp(-dt * .55); c.r += dt * 9 * c.v.length() } else c.s = 0; mesh.setMatrixAt(i, m.compose(c.p, q.setFromAxisAngle(s.set(.5, .7, .5).normalize(), c.r), s.setScalar(Math.max(c.s, 1e-7)))) } mesh.instanceMatrix.needsUpdate = true }}
}
// The path the leap will take, dotted in the air while the spider takes aim.
export function createArc(scene) {
  const n = 22, mesh = new T.InstancedMesh(new T.SphereGeometry(.0006, 10, 8), new T.MeshBasicMaterial({color: new T.Color(2.2, 1.5, .55), transparent: true, opacity: .9}), n), m = new T.Matrix4(); mesh.frustumCulled = false; scene.add(mesh); const tmp = new V(); let size = 0
  return (real, player, playing) => {
    size = damp(size, player.charging && playing ? 1 : 0, 14, real); mesh.visible = size > .02; if (!mesh.visible || !player.charging && !player.leaping) { if (!mesh.visible) return }
    if (player.charging) for (let i = 0; i < n; i++) { const t = player.flight * (i + 1.5) / (n + 1), s = size * lerp(1, .55, i / n); tmp.copy(player.pos).add(player.lift).addScaledVector(player.leap, t); tmp.y -= G * t * t / 2; mesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(tmp)) }
    else for (let i = 0; i < n; i++) { mesh.getMatrixAt(i, m); tmp.setFromMatrixPosition(m); mesh.setMatrixAt(i, m.makeScale(size, size, size).setPosition(tmp)) }
    mesh.instanceMatrix.needsUpdate = true
  }
}
