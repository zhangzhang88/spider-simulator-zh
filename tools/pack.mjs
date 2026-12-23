// Compress the exported level: meshopt geometry, Basis textures, WebP light atlas.
import {NodeIO, TextureInfo} from '@gltf-transform/core'
import {ALL_EXTENSIONS, KHRTextureBasisu, EXTMeshoptCompression} from '@gltf-transform/extensions'
import {dedup, prune, quantize, reorder} from '@gltf-transform/functions'
import {MeshoptEncoder} from 'meshoptimizer'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {createHash} from 'node:crypto'
import {mkdirSync, writeFileSync, readFileSync, existsSync, statSync} from 'node:fs'
const run = promisify(execFile), cache = 'assets-src/basis'
mkdirSync(cache, {recursive: true})
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder': MeshoptEncoder})
const doc = await io.read('assets-src/world.glb'), root = doc.getRoot()
await doc.transform(dedup(), prune({keepAttributes: true}))
const usage = new Map(), add = (t, k) => t && usage.set(t, (usage.get(t) || new Set()).add(k))
for (const m of root.listMaterials()) {
  add(m.getBaseColorTexture(), 'color'); add(m.getNormalTexture(), 'normal'); add(m.getMetallicRoughnessTexture(), 'data'); add(m.getOcclusionTexture(), 'data'); add(m.getEmissiveTexture(), 'color')
}
// Textures the player can never approach stay small.
const far = /kettle|shelves|wall_clock|pan_01|enamel|floor|oak|potted/i
const jobs = root.listTextures().map(t => async () => {
  const kinds = usage.get(t) || new Set(['data']), name = t.getName() || 'texture', bytes = t.getImage()
  const color = kinds.has('color'), normal = kinds.has('normal'), size = t.getSize()
  const args = ['-ktx2', '-mipmap', ...(color ? [] : ['-linear']), '-comp_level', '2', '-q', color ? '255' : normal ? '235' : '150']
  if (normal) args.push('-normal_map')
  if (far.test(name) && size[0] > 1024) args.push('-resample', '1024', '1024')
  const id = createHash('sha1').update(bytes).update(args.join()).digest('hex').slice(0, 16), out = `${cache}/${id}.ktx2`
  if (!existsSync(out)) {
    const src = `${cache}/${id}.${t.getMimeType() === 'image/png' ? 'png' : 'jpg'}`
    writeFileSync(src, bytes); await run('basisu', [...args, '-file', src, '-output_file', out], {maxBuffer: 1e8})
  }
  t.setImage(readFileSync(out)).setMimeType('image/ktx2')
  return [name, size.join('x'), [...kinds].join(), Math.round(statSync(out).size / 1024) + ' KB']
})
const rows = [], workers = Array.from({length: 5}, async () => { while (jobs.length) rows.push(await jobs.pop()()) })
await Promise.all(workers)
doc.createExtension(KHRTextureBasisu).setRequired(true)
await doc.transform(reorder({encoder: MeshoptEncoder}), quantize({quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 16}))
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method: EXTMeshoptCompression.EncoderMethod.QUANTIZE})
await io.write('assets-src/kitchen.glb', doc)
await run('cwebp', ['-q', '94', '-m', '6', 'assets-src/light.png', '-o', 'public/data/light.webp'])
if (process.argv.includes('-v')) console.table(rows)
for (const f of ['assets-src/kitchen.glb', 'public/data/light.webp', 'public/data/probes.bin']) console.log(f, (statSync(f).size / 1048576).toFixed(2), 'MB')
console.log('meshes', root.listMeshes().length, 'semantics', [...new Set(root.listMeshes().flatMap(m => m.listPrimitives().flatMap(p => p.listSemantics())))].join())
