// The dragline: a hair-thin safety thread that a jumping spider glues down before every leap. It runs straight and
// taut from there to the tip of the abdomen for as long as the spider is in the air, and goes slack once it has
// landed [Hill 2006]. It does not pull the spider anywhere. Each thread is an instanced ribbon.
import * as T from 'three'
import {screen} from './hair.js'
const SEG = 28, MAX = 64
export function createSilk(scene) {
  const g = new T.InstancedBufferGeometry(), p = [], index = []
  for (let i = 0; i <= SEG; i++) p.push(-1, i / SEG, 0, 1, i / SEG, 0)
  for (let i = 0; i < SEG; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(index)
  const from = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), to = from.clone(), look = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
  for (const a of [from, to, look]) a.setUsage(T.DynamicDrawUsage)
  g.setAttribute('from', from); g.setAttribute('to', to); g.setAttribute('look', look); g.instanceCount = MAX
  const material = new T.ShaderMaterial({
    // It has a depth of its own, or the lens would blur it together with whatever is far behind it.
    transparent: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -40, uniforms: {screen, time: {value: 0}, sunDir: {value: new T.Vector3()}},
    vertexShader: `attribute vec3 from,to;attribute vec4 look;uniform vec2 screen;uniform float time;varying float vA,vT,vSpark;
    vec3 at(float t){vec3 q=mix(from,to,t);float s=4.*t*(1.-t);q.y-=look.x*s;
      vec3 d=normalize(to-from+1e-6),a=normalize(cross(d,vec3(.31,.2,.93)));
      return q+a*sin(t*18.-time*34.)*look.z*s*.012;}
    void main(){float t=position.y;vec3 c=at(t),d=normalize(at(min(1.,t+.02))-at(max(0.,t-.02))+1e-7),e=normalize(cameraPosition-c);
      vec3 side=normalize(cross(d,e)+1e-7);float dist=-(viewMatrix*vec4(c,1.)).z;
      float px=dist/(projectionMatrix[1][1]*screen.y)*2.,w=max(look.w,px*1.45);
      // Right in front of the lens it would be blurred into a broad band.
      vA=look.y*min(1.,.3+look.w/px*.6)*smoothstep(.014,.046,dist);vT=t;
      vSpark=pow(max(1.-abs(dot(d,e)),0.),3.);gl_Position=projectionMatrix*viewMatrix*vec4(c+side*position.x*w*.5,1.);if(look.y<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
    fragmentShader: `varying float vA,vT,vSpark;void main(){if(vA<.03)discard;float bead=.7+.3*sin(vT*240.);gl_FragColor=vec4(vec3(1.7,1.55,1.3)*(.55+vSpark*bead),vA);}`
  })
  const mesh = new T.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh)
  const left = [], end = new T.Vector3(), SHOWN = .5, THIN = .00006 // strands that stay for a while; m
  const set = (i, a, b, sag, alpha, wobble, width) => { from.setXYZ(i, a.x, a.y, a.z); to.setXYZ(i, b.x, b.y, b.z); look.setXYZW(i, sag, alpha, wobble, width) }
  return {
    // The thread the spider is on right now. 0 runs from the spider to where it is glued down, or to the edge of the
    // table if it bends there, and then 1 is the rest.
    follow(player, tail, hands) {
      const on = player.mode === 'reel' || player.leaping && player.mode !== 'ground'; look.setY(0, 0); look.setY(1, 0); if (!on) return
      end.copy(tail).lerp(hands, player.haul); const lip = player.over(end), held = player.rope ? T.MathUtils.smoothstep(player.rope.t, 0, .3) : 0, seen = SHOWN + .4 * held, thick = THIN * (1 + 1.4 * held) // what it hangs on is worth seeing
      set(0, lip || player.tie, end, 0, seen, 0, thick); if (lip) set(1, player.tie, lip, 0, seen, 0, thick)
    },
    // Landed: what was taut a moment ago eases down to `b` and lies there until it is lost from sight.
    leave(a, b, sag, life = Infinity) {
      if (left.length >= MAX - 2) left.shift()
      left.push({a: a.clone(), from: end.clone(), to: b.clone(), b: end.clone(), sag, life, age: 0})
    },
    clear() { left.length = 0; look.setY(0, 0); look.setY(1, 0) },
    update(dt, time) {
      material.uniforms.time.value = time
      for (let i = left.length - 1; i >= 0; i--) { left[i].age += dt; if (left[i].age > left[i].life) left.splice(i, 1) }
      for (let i = 0; i < MAX - 2; i++) {
        const s = left[i]
        if (s) { const k = 1 - Math.exp(-s.age * 7) * (1 + s.age * 7); set(i + 2, s.a, s.b.lerpVectors(s.from, s.to, k), s.sag * k, Math.min(1, (s.life - s.age) / 1.8) * SHOWN, 0, THIN) }
        else look.setY(i + 2, 0)
      }
      from.needsUpdate = to.needsUpdate = look.needsUpdate = true
    }
  }
}
