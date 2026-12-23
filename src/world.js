import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {MeshBVH} from 'three-mesh-bvh'
import {get, getPieces} from './fetch.js'
import {LOOK, PARTS, files, more} from './phone.js'
import {taller, where} from './ktx.js'
import {createSky} from './sky.js'
import {createPictures, later, owner, packed, plain} from './pictures.js'
import {arrives, baked, lit, setProbes} from './light.js'

const at = name => new URL(name, document.baseURI).href

export const loadLevel = async () => JSON.parse(new TextDecoder().decode(await get(at('data/level.json'))))
// Long jobs are cut into pieces, so the spider keeps moving while they are done.
const breathe = () => new Promise(r => setTimeout(r))

// The kitchen comes in parts, each as a promise. `shape` is everything but the pictures, so it can be made ready while
// those are still on their way. It is not in the scene yet: the caller decides when. `looks` is the pictures and the light.
// `sky` comes by itself, a little earlier.
export function loadWorld(level, renderer, onProgress, onWait) {
  let bytes = 0; const late = new Set(), atlas = new T.Texture()
  Object.assign(atlas, {flipY: false, colorSpace: T.SRGBColorSpace, channel: 1, anisotropy: 4})
  // The texture decoder is asked for now, not when it is needed. If that fails, reading the textures says so.
  const ktx = new KTX2Loader().setTranscoderPath(at('basis/')).detectSupport(renderer); ktx.init().catch(() => {})
  // The shapes have the line to themselves until they are nearly here: they are what the most work is waiting for.
  const [first, ...others] = files(LOOK); let near; const nearly = new Promise(r => { near = r }), limit = .85 * __SIZES__[first]
  const load = n => (PARTS.test(n) ? getPieces : get)(at('data/' + n), {whole: __SIZES__[n], onBytes: b => { onProgress(bytes += b); if (bytes > limit) near() }, onWait: w => { late[w ? 'add' : 'delete'](n); onWait(late.size > 0) }})
  const glb = load(first), rest = others.map(n => nearly.then(() => load(n))), shape = glb.then(file => build(level, renderer, atlas, file)); glb.then(near, near)
  const sky = rest.at(-2).then(b => createSky(renderer, new Blob([b], {type: 'image/webp'})))
  const looks = Promise.all([shape, sky, ...rest]).then(parts => dress(level, renderer, atlas, ktx, ...parts)); looks.catch(() => ktx.dispose())
  for (const p of [shape, sky]) p.catch(() => {}); return {shape, sky, looks}
}

async function build(level, renderer, atlas, glb) {
  MeshoptDecoder.useWorkers?.(2)
  const loader = new GLTFLoader().setKTX2Loader(later).setMeshoptDecoder(MeshoptDecoder), gltf = await loader.parseAsync(glb, '')
  await breathe()

  const anis = Math.min(16, renderer.capabilities.getMaxAnisotropy()), seen = new Set(), solids = []
  const bulbs = [], settled = []
  gltf.scene.updateMatrixWorld(true)
  gltf.scene.traverse(o => {
    if (!o.isMesh) return
    const name = (o.name + ' ' + (o.parent?.name || ''))
    const light = /light/.test(name.split(' ').find(s => /^(light|table|prop|back|room)/.test(s)) || '')
    solids.push(o); o.castShadow = o.receiveShadow = true
    const m = o.material
    if (!seen.has(m)) {
      seen.add(m)
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (m[k]) m[k].anisotropy = anis
      if (light) {
        if (m.emissiveIntensity > 1 || m.name === 'bulb') { bulbs.push(m); m.emissive.setRGB(1, .5, .17); m.emissiveIntensity = 7; m.color.setRGB(.5, .3, .12) }
        lit(m, {still: true})
      } else baked(m, atlas, level.lightRange)
      if (/curtain|linen/.test(m.name)) m.side = T.DoubleSide
      arrives(m)
    }
    if (m.name === 'bulb') o.castShadow = false
  })
  // Three props were packed a little above what carries them, by this many metres. At this scale it shows.
  const HOVER = {'prop:cup': .00115, 'prop:cup.001': .00115, 'prop:carrot_cake': .00165}
  gltf.scene.traverse(o => { const gap = HOVER[o.userData.name || o.name]; if (gap) { o.position.y -= gap; settled.push(o.name) } }); gltf.scene.updateMatrixWorld(true)

  // One collision mesh for everything the spider can touch.
  let total = 0
  for (const o of solids) total += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count
  const flat = new Float32Array(total * 3), v = new T.Vector3(); let w = 0, start = performance.now()
  for (const o of solids) {
    if (performance.now() - start > 8) { await breathe(); start = performance.now() }
    const {index, attributes: {position}} = o.geometry, n = index ? index.count : position.count
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld); flat[w++] = v.x; flat[w++] = v.y; flat[w++] = v.z }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(flat, 3))
  await breathe()
  const bvh = new MeshBVH(g, {maxLeafTris: 8})
  // Nothing here may hold on to `gltf`: it carries the whole file with it.
  const kitchen = gltf.scene, number = owner(gltf.parser), pictures = new Map()
  for (const m of seen) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m[k] && m[k] !== atlas) pictures.set(m[k], number(m[k]))
  return {level, bvh, settled, scene: kitchen, pictures, bulbs, anchors: level.bulbs.map(a => new T.Vector3(...a)), sunDir: new T.Vector3(...level.sun).normalize()}
}

async function dress(level, renderer, atlas, ktx, {scene: kitchen, pictures}, sky, ...parts) {
  const [light, , probes] = parts.splice(-3), lightFile = new Blob([light], {type: 'image/webp'}); setProbes(probes, level.probes)
  // What there is of each picture: the small one, and the larger sizes that have arrived since.
  const steps = [], add = file => { const blob = new Blob([file]), places = where(file); steps.push(n => blob.slice(...places[n]).arrayBuffer()); return places.map(([from, to]) => to - from) }
  parts.forEach(add); const file = n => { const have = steps.slice(); return {async arrayBuffer() { let whole = await have[0](n); for (const step of have.slice(1)) whole = taller(whole, await step(n)); return whole.buffer ?? whole } } }
  const decode = async buffer => new Promise((done, fail) => ktx.parse(buffer, done, fail))
  const list = [...pictures].map(([t, n]) => Object.assign(packed(t, file(n), decode), {number: n})), send = createPictures([plain(atlas, lightFile), ...list], t => renderer.initTexture(t))
  // The decoder starts new workers when it is needed again.
  const all = async (...how) => { let over = true; try { over = await send(...how) } finally { if (over) ktx.workerPool.dispose() } return over }
  return {sky,
    // Sends every picture to the graphics card, the first time and after a reset.
    async send(pause, tell) { if (await all(pause, tell)) await sky.fill() },
    // Then the larger sizes come, while the game already runs. If they do not, it stays as it is.
    async sharpen(pause) {
      for (const f of more(LOOK)) {
        const size = add(await getPieces(at('data/' + f), {whole: __SIZES__[f]})), larger = list.filter(p => size[p.number]).sort((a, b) => size[b.number] - size[a.number])
        for (const p of larger) p.file = file(p.number)
        await all(pause, undefined, larger)
      }
    },
    show(scene) { scene.background = sky.texture; scene.userData.sky = 6 * level.skyStrength * .55; scene.backgroundIntensity = 0; scene.backgroundRotation.y = Math.PI + level.skyYaw; scene.add(kitchen) }}
}
