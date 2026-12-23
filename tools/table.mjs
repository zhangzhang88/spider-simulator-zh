// Writes the shape of everything the spider can touch, as the game builds it, for tools/walks.mjs: node tools/table.mjs table.bin
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import {readFileSync, writeFileSync} from 'node:fs'
import {Matrix4, Vector3} from 'three'
await MeshoptDecoder.ready
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder': MeshoptDecoder}).read('public/data/kitchen.glb')
const HOVER = Object.fromEntries([...readFileSync('src/world.js', 'utf8').match(/HOVER = \{(.*?)\}/)[1].matchAll(/'([^']+)': ([\d.]+)/g)].map(m => [m[1], +m[2]]))
const out = [], v = new Vector3(), m = new Matrix4(), e = []
for (const node of doc.getRoot().listNodes()) {
  if (!node.getMesh()) continue
  let gap = 0; for (let n = node; n; n = n.getParentNode()) gap ||= HOVER[n.getName()] || 0
  m.fromArray(node.getWorldMatrix())
  for (const p of node.getMesh().listPrimitives()) { const at = p.getAttribute('POSITION'), ix = p.getIndices(); for (let i = 0, n = (ix || at).getCount(); i < n; i++) { v.fromArray(at.getElement(ix ? ix.getScalar(i) : i, e)).applyMatrix4(m); out.push(v.x, v.y - gap, v.z) } }
}
writeFileSync(process.argv[2], new Uint8Array(new Float32Array(out).buffer)); console.log(out.length / 9, 'triangles')
