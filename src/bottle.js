// A green bottle fly, Lucilia sericata, about 10 mm long. Like the spider it is made
// here from shapes, with no model file. One unit is 1.85 mm. +Z is forward, +Y is up.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {lit} from './light.js'

const V = T.Vector3, {smoothstep} = T.MathUtils
export const UNIT = .00185, FLOOR = -2
const seeded = seed => () => ((seed = Math.imul(seed ^ seed >>> 15, 1 | seed)), (seed ^= seed + Math.imul(seed ^ seed >>> 7, 61 | seed)), ((seed ^ seed >>> 14) >>> 0) / 4294967296)

const GREEN = new T.Color(.05, .3, .13), COPPER = new T.Color(.42, .27, .07), BLUE = new T.Color(.03, .2, .27), BLACK = new T.Color(.012, .011, .012)
const SILVER = new T.Color(.5, .5, .47), EYE = new T.Color(.11, .014, .008), PALE = new T.Color(.62, .55, .4)

// Every part carries its own metalness, roughness and a mark for faceted eyes.
function finish(g, paint, metal, rough, facet = 0) {
  g = g.index ? g : mergeVerticesSafe(g); g.deleteAttribute('uv')
  const p = g.attributes.position, n = g.attributes.normal, colour = new Float32Array(p.count * 3), surf = new Float32Array(p.count * 3), c = new T.Color(), a = new V(), b = new V()
  for (let i = 0; i < p.count; i++) {
    if (paint.isColor) c.copy(paint); else paint(a.fromBufferAttribute(p, i), b.fromBufferAttribute(n, i), c)
    colour.set([c.r, c.g, c.b], i * 3); surf.set([metal, rough, facet], i * 3)
  }
  g.setAttribute('color', new T.BufferAttribute(colour, 3)); g.setAttribute('surf', new T.BufferAttribute(surf, 3))
  return g
}
const mergeVerticesSafe = g => { g.setIndex([...Array(g.attributes.position.count).keys()]); return g }
function blob([x, y, z], [rx, ry, rz], shape, w = 28, h = 20) {
  const g = new T.SphereGeometry(1, w, h), p = g.attributes.position, d = new V()
  for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i); const k = shape ? shape(d) : 1; p.setXYZ(i, x + d.x * rx * k, y + d.y * ry * k, z + d.z * rz) }
  g.computeVertexNormals(); return g
}
const up = new V(0, 1, 0), turn = new T.Quaternion(), way = new V()
function rod(from, to, r0, r1, sides = 7) {
  way.subVectors(to, from); const length = way.length(), g = new T.CylinderGeometry(r1, r0, length, sides, 1)
  g.applyQuaternion(turn.setFromUnitVectors(up, way.normalize())); g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2)
  return g
}
const hair = (list, at, dir, length, width = .017) => list.push(finish(rod(at, at.clone().addScaledVector(dir, length), width, .002, 3), BLACK, 0, .5))

const metal = (p, n, c) => { c.copy(GREEN).lerp(BLUE, smoothstep(-n.y, -.2, .8)).lerp(COPPER, .55 * smoothstep(n.y, .55, 1) + .12 * Math.sin(p.x * 3 + p.z * 2)) }

function leg(list, hip, knee, ankle, toe, random) {
  const thigh = hip.clone().lerp(knee, .45), skinny = (a, b, r0, r1) => list.push(finish(rod(a, b, r0, r1, 9), BLACK, 0, .42)), joint = (p, r) => list.push(finish(blob(p.toArray(), [r, r, r], null, 9, 7), BLACK, 0, .42))
  skinny(hip, thigh, .075, .11); joint(thigh, .11); skinny(thigh, knee, .11, .07); joint(knee, .072); skinny(knee, ankle, .062, .042); joint(ankle, .044)
  // Five short foot segments, then the pads that hold on to glass.
  for (let i = 0; i < 5; i++) list.push(finish(rod(ankle.clone().lerp(toe, i / 5), ankle.clone().lerp(toe, (i + .88) / 5), .04, .034, 5), BLACK, 0, .5))
  list.push(finish(blob(toe.toArray(), [.055, .03, .08], null, 8, 6), PALE, 0, .6))
  for (let i = 0; i < 9; i++) { const upper = i < 4, a = upper ? hip : knee, b = upper ? knee : ankle, at = a.clone().lerp(b, .2 + .75 * random()); way.subVectors(b, a).normalize(); hair(list, at, new V(random() - .5, random() - .5, random() - .5).addScaledVector(way, .55).normalize(), .2 + random() * .12, .013) }
}

export function bottleFly() {
  const random = seeded(11), parts = [], d = new V(), n = new V()
  // Thorax, with the shallow groove across its back, and the shield behind it.
  const thorax = p => 1 - .045 * Math.exp(-((p.z + .02) ** 2) / .004) * smoothstep(p.y, 0, .5) - .1 * smoothstep(-p.y, .4, 1)
  parts.push(finish(blob([0, 0, 0], [.95, .93, 1.22], thorax, 40, 28), metal, 1, .3))
  parts.push(finish(blob([0, .44, -1.13], [.56, .32, .44]), metal, 1, .3))
  // Four plates on the abdomen, each overlapping the next.
  const plates = p => { const s = (1 - p.z) * 2.1; return 1 - .05 * smoothstep(s - Math.floor(s), .72, 1) - .12 * smoothstep(-p.z, .3, 1) }
  parts.push(finish(blob([0, -.1, -2.02], [1.04, .86, 1.32], plates, 40, 44), metal, 1, .26))
  // Head: a silvery face between two eyes that nearly fill it.
  parts.push(finish(blob([0, -.02, 1.46], [.8, .72, .4]), BLACK, .1, .6))
  parts.push(finish(blob([0, -.2, 1.66], [.34, .5, .27]), (p, n, c) => c.copy(SILVER).lerp(BLACK, .85 * smoothstep(p.y, -.02, .22)), .25, .5))
  for (const s of [-1, 1]) {
    const eye = blob([0, 0, 0], [.45, .7, .5], null, 36, 28); eye.rotateY(.28 * s); eye.translate(.56 * s, .06, 1.52); parts.push(finish(eye, EYE, .1, .24, 1))
    parts.push(finish(rod(new V(.09 * s, .06, 1.88), new V(.11 * s, -.2, 1.96), .035, .055, 8), BLACK, 0, .5)); hair(parts, new V(.12 * s, -.06, 2), new V(.75 * s, .2, .5).normalize(), .42, .014)
    const root = new V(.7 * s, .02, -.98), knob = new V(1.02 * s, .1, -1.16); parts.push(finish(rod(root, knob, .025, .02, 5), PALE, 0, .5), finish(blob(knob.toArray(), [.055, .05, .07], null, 10, 8), PALE, 0, .5))
  }
  parts.push(finish(rod(new V(0, -.55, 1.6), new V(0, -.98, 1.72), .14, .1), BLACK, 0, .5), finish(blob([0, -1.02, 1.74], [.17, .07, .2], null, 12, 8), BLACK, 0, .4))
  // Bristles: rows on the back, a fringe round the end of the abdomen.
  for (let i = 0; i < 230; i++) {
    const back = i < 105, y = back ? .1 + .9 * random() : -.5 + 1.4 * random(), a = random() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - y * y))
    d.set(Math.cos(a) * r, y, Math.sin(a) * r); if (!back && d.z > .1) continue
    const at = back ? new V(d.x * .94, d.y * .92, d.z * 1.2) : new V(d.x * 1.02, d.y * .84 - .1, d.z * 1.3 - 2.02)
    n.copy(d).add(new V(0, .1, -.85)).normalize(); hair(parts, at, n, back ? .2 + random() * .3 : .18 + random() * .25 + .22 * smoothstep(-d.z, .6, 1), .016)
  }
  for (const s of [-1, 1]) {
    leg(parts, new V(.5 * s, -.72, -.05), new V(1.6 * s, -.35, .05), new V(2 * s, -1.6, .1), new V(2.35 * s, FLOOR + .05, .22), random)
    leg(parts, new V(.42 * s, -.7, -.62), new V(1.35 * s, -.25, -1.3), new V(1.75 * s, -1.6, -2.1), new V(1.95 * s, FLOOR + .05, -2.65), random)
  }
  // The front legs move on their own, because a resting fly keeps washing its hands.
  const fronts = [1, -1].map(s => { const list = []; leg(list, new V(), new V(.62 * s, .08, .72), new V(.55 * s, -.95, 1.25), new V(.5 * s, FLOOR + .77, 1.72), random); return mergeGeometries(list) })
  return {body: mergeGeometries(parts), fronts, hips: [1, -1].map(s => new V(.42 * s, -.72, .62))}
}

export function bottleSkin() {
  const m = lit(new T.MeshPhysicalMaterial({color: 0xffffff, vertexColors: true, metalness: 1, roughness: 1, iridescence: .55, iridescenceIOR: 1.6, iridescenceThicknessRange: [260, 420], envMapIntensity: 1.25})), before = m.onBeforeCompile
  m.onBeforeCompile = function (s, r) {
    before.call(this, s, r)
    s.vertexShader = 'attribute vec3 surf;varying vec3 vSurf,vSpot,vWay;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf=surf;vSpot=position;vWay=normal;')
    s.fragmentShader = `varying vec3 vSurf,vSpot,vWay;
      float cell(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
      float grain(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(cell(i),cell(i+vec3(1,0,0)),f.x),mix(cell(i+vec3(0,1,0)),cell(i+vec3(1,1,0)),f.x),f.y),mix(mix(cell(i+vec3(0,0,1)),cell(i+vec3(1,0,1)),f.x),mix(cell(i+vec3(0,1,1)),cell(i+vec3(1,1,1)),f.x),f.y),f.z);}
      // Distance to the edge of a hexagonal cell: one lens of a compound eye.
      float lens(vec2 p){vec2 s=vec2(1.,1.732),a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5,g=dot(a,a)<dot(b,b)?a:b;g=abs(g);return .5-max(dot(g,s*.5),g.x);}
      ` + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vSurf.y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vSurf.x;')
      .replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      {
        float relief=0.,size;
        if(vSurf.z>.5){vec3 w=normalize(vWay);vec2 q=vec2(atan(w.x,w.z),asin(clamp(w.y,-1.,1.)))*19.;size=length(fwidth(q));float e=smoothstep(.0,.22,lens(q))*(1.-smoothstep(.11,.3,size));relief=e*.007;diffuseColor.rgb*=mix(.55+.6*e,1.,smoothstep(.11,.3,size));}
        else if(vSurf.x>.5){size=length(fwidth(vSpot))*22.;float fade=1.-smoothstep(.4,1.2,size);float g=grain(vSpot*22.);relief=(g*.6+grain(vSpot*47.)*.4)*.0045*fade;roughnessFactor+=.05+.12*g*fade+.06*(1.-fade);}
        vec3 px=dFdx(vViewPosition),py=dFdy(vViewPosition),r1=cross(py,normal),r2=cross(normal,px);float det=dot(px,r1);
        // Relief is in fly units, positions are in metres.
        vec3 slope=sign(det)*(dFdx(relief)*r1+dFdy(relief)*r2)*${UNIT};normal=normalize(abs(det)*normal+slope);
      }`)
  }
  m.customProgramCacheKey = () => 'bottle'
  return m
}

// The wing, drawn once: a clear membrane, brown veins and a slightly smoky root.
function wingPicture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d')
  const outline = () => { g.beginPath(); g.moveTo(8, 226); g.bezierCurveTo(180, 96, 520, 40, 800, 92); g.bezierCurveTo(960, 124, 1020, 196, 1012, 262); g.bezierCurveTo(1000, 380, 800, 470, 560, 474); g.bezierCurveTo(380, 474, 250, 430, 170, 360); g.bezierCurveTo(110, 322, 40, 290, 8, 226) }
  outline(); g.save(); g.clip()
  const haze = g.createLinearGradient(0, 0, 1024, 0); haze.addColorStop(0, 'rgba(92,70,42,.5)'); haze.addColorStop(.25, 'rgba(150,140,120,.17)'); haze.addColorStop(1, 'rgba(170,165,150,.13)'); g.fillStyle = haze; g.fillRect(0, 0, 1024, 512)
  g.strokeStyle = 'rgba(38,24,14,.92)'; g.lineCap = 'round'
  const vein = (w, ...p) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); g.bezierCurveTo(...p.slice(2)); g.stroke() }
  vein(11, 8, 224, 180, 100, 520, 44, 800, 96); vein(7, 30, 226, 200, 140, 400, 92, 560, 62); vein(6, 60, 228, 260, 170, 560, 112, 850, 108); vein(6, 60, 230, 300, 200, 640, 168, 985, 190)
  vein(6, 60, 234, 300, 250, 560, 262, 760, 262); vein(6, 760, 262, 850, 262, 860, 214, 976, 182) // the elbow vein that marks a blow fly
  vein(5, 70, 240, 260, 290, 480, 350, 690, 452); vein(5, 70, 244, 200, 310, 300, 380, 380, 462); vein(5, 470, 178, 474, 206, 470, 230, 462, 256); vein(5, 700, 262, 670, 300, 650, 350, 610, 416)
  g.restore(); g.lineWidth = 3; g.strokeStyle = 'rgba(48,32,20,.6)'; outline(); g.stroke()
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t
}
export function bottleWing() {
  const g = new T.PlaneGeometry(3.5, 1.75, 14, 6), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 1.75, y = p.getY(i); p.setXYZ(i, x, .07 * Math.sin(x * 1.1) + .025 * Math.sin(y * 9) * Math.min(1, x), y) }
  g.computeVertexNormals()
  const m = lit(new T.MeshPhysicalMaterial({map: wingPicture(), transparent: true, side: T.DoubleSide, depthWrite: false, roughness: .22, iridescence: .35, iridescenceIOR: 1.35, iridescenceThicknessRange: [220, 520], specularIntensity: 1})), before = m.onBeforeCompile
  m.onBeforeCompile = function (s, r) {
    before.call(this, s, r)
    // A clear film still shines, and its colour follows its thickness.
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      { float edge=1.-abs(dot(normalize(vViewPosition),normal)),film=vMapUv.x*5.+sin(vMapUv.y*7.+vMapUv.x*4.)*1.3+edge*3.;
        vec3 sheen=.5+.5*cos(6.2832*(film*.5+vec3(0.,.33,.67))),shine=reflectedLight.indirectSpecular+reflectedLight.directSpecular;
        float inside=step(.02,diffuseColor.a),glow=max(shine.r,max(shine.g,shine.b));
        outgoingLight=(outgoingLight-shine)*diffuseColor.a+shine*mix(vec3(1.),sheen*1.5,.32)*inside;diffuseColor.a=clamp(diffuseColor.a+glow*.12*inside,0.,1.);outgoingLight/=max(diffuseColor.a,.02); }
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'wing'
  return {geometry: g, material: m}
}
