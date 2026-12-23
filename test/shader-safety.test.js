import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const SRC = new URL('../src/', import.meta.url)
const UNCLAMPED = /\bpow\(\s*1(?:\.0?)?\s*-(?!\s*clamp\()[^,;]*\bdot\(/g

const unclamped = code => [...code.matchAll(UNCLAMPED)].map(m => code.slice(0, m.index).split('\n').length)

test('the check tells an unclamped fresnel base from a clamped one', () => {
  assert.deepEqual(unclamped('pow(1.0 - max(dot(n, v), 0.0), 3.0)'), [1])
  assert.deepEqual(unclamped('\npow(1.-abs(dot(n,v)),3.)'), [2])
  assert.deepEqual(unclamped('pow(max(1.0 - max(dot(n, v), 0.0), 0.0), 3.0)'), [])
  assert.deepEqual(unclamped('pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0)'), [])
  assert.deepEqual(unclamped('pow(1.0 - r, 1.6) * dot(n, v)'), [])
})

test('no shader raises an unclamped 1.0 - dot() to a power', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.js'))
  assert.ok(files.includes('hair.js'))
  assert.deepEqual(files.flatMap(f => unclamped(readFileSync(new URL(f, SRC), 'utf8')).map(line => `${f}:${line}`)), [])
})

test('the lamp for the shade shines on what lives, not on what is part of the room', async () => {
  const T = await import('three'), {lit} = await import('../src/light.js')
  const made = how => { const m = lit(new T.MeshStandardMaterial(), how), s = {uniforms: {}, fragmentShader: '#include <lights_fragment_end>'}; m.onBeforeCompile(s); return [s.fragmentShader, m.customProgramCacheKey()] }
  const [alive, a] = made(), [still, b] = made({still: true})
  assert.ok(!alive.includes('#define STILL') && /\n#define STILL\n/.test(still)); assert.ok(alive.includes('#ifndef STILL')); assert.notEqual(a, b)
  assert.match(readFileSync(new URL('world.js', SRC), 'utf8'), /lit\(m, \{still: true\}\)/)
})
