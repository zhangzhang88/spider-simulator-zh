// The camera on every screen, around a spider on an empty table.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createCamera} from '../src/camera.js'
import {createOrbit} from '../src/orbit.js'
import {createPlayer} from '../src/player.js'
import {createSpider} from '../src/spider.js'
import {createView} from '../src/view.js'
import {NOTES} from '../src/notes.js'

const nothing = new Proxy({}, {get: () => () => {}}), bvh = new MeshBVH(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)), spider = createSpider({density: .01}), STEP = 1 / 60
function set(aspect = 16 / 9) {
  const camera = new T.PerspectiveCamera(58, aspect, .0035, 14), orbit = createOrbit(), cam = createCamera(camera, orbit), player = createPlayer(bvh, nothing), view = createView(bvh), game = {screen: 'menu', note: 0, over: 0, look: 0, shake: 0}; let clock = 0
  player.reset(); player.pos.set(0, .0052, 0); spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation); spider.plant(player.surface); spider.root.updateMatrixWorld(true)
  const run = (seconds, each = () => {}) => { for (let t = 0; t < seconds; t += STEP) { clock += STEP; cam.frame(STEP, STEP, {game, player, spider, view, bvh, clock}); each() } }
  return {camera, orbit, cam, player, game, run, away: () => camera.position.distanceTo(player.pos), shown: () => player.pos.clone().project(camera)}
}
for (const [name, aspect] of [['wide', 16 / 9], ['tall', 9 / 19]]) test('from page to page the lens never goes through the animal or the table: ' + name, () => {
  const s = set(aspect); s.run(1); let near = 9, low = 9; const look = () => { near = Math.min(near, s.away()); low = Math.min(low, s.camera.position.y) }
  s.game.screen = 'notes'; for (const i of [...NOTES.keys(), 3, 0, 7, 1]) { s.game.note = i % NOTES.length; s.cam.settle = s.cam.side = 0; s.run(1.2, look) }
  s.game.screen = 'menu'; s.cam.settle = 0; s.run(2, look)
  assert.ok(near > .008, 'as near as ' + near); assert.ok(low > .001, 'as low as ' + low)
})
test('the animal is in the picture in the menu, in play and at the end', () => {
  for (const aspect of [16 / 9, 9 / 19]) { const s = set(aspect); for (const screen of ['menu', 'play', 'over']) { s.game.screen = screen; s.run(2.5); const p = s.shown(); assert.ok(Math.abs(p.x) < .8 && Math.abs(p.y) < .8 && p.z < 1, `${screen} at ${p.toArray()}`) } }
})
test('the hand turns the view one to one, but not over the top', () => {
  const {cam} = set(), was = cam.yaw; cam.turn(100, 0, .002); assert.ok(Math.abs(cam.yaw - was + .2) < 1e-9)
  cam.turn(0, 1e5, .002); assert.equal(cam.pitch, 1.25); cam.turn(0, -1e5, .002); assert.equal(cam.pitch, -.75); cam.hold = .3; assert.equal(cam.heading(), cam.yaw + .3)
})
test('what is sharp includes the animal', () => {
  const s = set(); s.game.screen = 'play'; s.run(3); const deep = -s.player.pos.clone().applyMatrix4(s.camera.matrixWorldInverse).z; assert.ok(s.cam.near < deep && s.cam.far > deep, `${s.cam.near} ${deep} ${s.cam.far}`)
})
