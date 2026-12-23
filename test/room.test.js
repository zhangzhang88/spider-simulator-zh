// After a graphics reset the sun and every reflection used to stay gone, because their pictures were only taken once.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createRoom} from '../src/room.js'

function setup() {
  const scene = new T.Scene(), sun = new T.DirectionalLight(), table = new T.Group(), shots = []; scene.add(sun, table)
  const shoot = (_, s) => { const shot = {texture: new T.Texture(), gone: false, dispose() { this.gone = true }, saw: s.children.filter(o => o.visible), lit: s.environmentIntensity, sun: sun.shadow.needsUpdate}; shots.push(shot); return shot }
  return {scene, sun, table, shots, shoot}
}
test('the room is pictured again, without the animals in it', () => {
  const {scene, sun, table, shots, shoot} = setup(), room = createRoom(null, scene, sun, shoot)
  assert.equal(sun.shadow.autoUpdate, false); assert.equal(scene.environment, shots[0].texture)
  const spider = new T.Group(), resting = new T.Group(); resting.visible = false; scene.add(spider, resting)
  sun.shadow.needsUpdate = false; room.picture()
  assert.deepEqual(shots[1].saw, [sun, table]); assert.equal(shots[1].sun, true, 'sun shadows are drawn again'); assert.equal(shots[1].lit, 0, 'a wiped picture must not light the new one'); assert.equal(scene.environmentIntensity, 1)
  assert.equal(scene.environment, shots[1].texture); assert.equal(shots[0].gone, true); assert.equal(shots[1].gone, false)
  assert.equal(spider.visible, true); assert.equal(resting.visible, false, 'what was hidden stays hidden')
})
test('a picture that fails still brings the animals back', () => {
  const {scene, sun, shoot} = setup(); let broken = false
  const room = createRoom(null, scene, sun, (...a) => { if (broken) throw new Error('lost again'); return shoot(...a) }), spider = new T.Group(); scene.add(spider); broken = true
  assert.throws(() => room.picture(), /lost again/); assert.equal(spider.visible, true)
})
