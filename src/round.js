// The rules of a round: the clock, the score and when the swatter comes. Nothing here knows about the page, the sound
// or the camera. It works on a plain object, `g`, and says what happened, so it can be tested and run anywhere.
import {MathUtils} from 'three'
const {clamp, lerp, damp} = MathUtils
export const ROUND = 75, DODGE = 250 // seconds; points for a swat that just missed

// How every round starts.
export const blank = () => ({time: ROUND, score: 0, combo: 0, comboTime: 0, caught: 0, topCombo: 0, idle: 0, onTable: 0, attack: 0, over: 0, slow: 1, grey: 0, shake: 0, elapsed: 0, spooked: 0, tick: 0, film: 1, calm: 0, told: 0, falls: 0, look: 0, seen: 0, walked: 0, longest: 0, fresh: 0, sent: false, reason: ''})

// A fly is caught, `far` metres from where the leap began. One caught in the air counts double.
export function take(g, air, far) {
  g.combo = Math.min(8, g.combo + 1); g.comboTime = 8; g.topCombo = Math.max(g.topCombo, g.combo); g.caught++
  const points = 100 * g.combo * (air ? 2 : 1); g.score += points; g.time = Math.min(ROUND, g.time + 3); g.slow = air ? .2 : .7
  const record = air && far > Math.max(.05, g.longest + .001); if (air) g.longest = Math.max(g.longest, far)
  return {points, record}
}
// The clock waits while the first round teaches, for 40 seconds at most.
export function run(g, dt) {
  if (!g.lesson || g.lesson > 40) { g.elapsed += dt; g.time -= dt }
  g.slow = damp(g.slow, 1, 5, dt)
  const lapsed = g.combo > 0 && (g.comboTime -= dt) <= 0; if (lapsed) g.combo = 0
  const shown = Math.max(0, Math.ceil(g.time)), ticked = shown !== g.tick; g.tick = shown
  return {lapsed, ticked, shown, late: shown <= 10, out: g.time <= 0}
}
// After the end time runs slow and the colour goes. True once it is time for the results.
export function fade(g, real, dt) {
  const swat = g.reason === 'swat'; g.over += real
  g.slow = damp(g.slow, swat ? g.over < .35 ? .4 : 1 : .25, 6, real); g.grey = damp(g.grey, .75, 2.4, dt)
  return g.over > (swat ? 3.2 : 2.4)
}
// The swatter goes for spiders that hang around in one spot, sooner and faster as the round goes on.
// Gives back how fast it comes, or 0. `reach()` says whether it could hit the spider where it is now.
export function hunted(g, dt, pos, reach) {
  if (pos.distanceTo(g.nest) > .16) { g.nest.copy(pos); g.onTable = 0 } else g.onTable += dt
  g.attack -= dt
  const patience = lerp(7, 3.4, clamp(g.elapsed / 90, 0, 1))
  if (g.elapsed <= 13 || g.attack > 0 || g.onTable <= patience || !reach()) return 0
  g.attack = lerp(6, 3, clamp(g.elapsed / 90, 0, 1)); return lerp(.72, 1.6, clamp(g.elapsed / 110, 0, 1))
}
