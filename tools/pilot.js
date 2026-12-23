// Plays the game by itself, the way a careful player would: walk, stalk, crouch,
// pounce. Used for balance runs and for filming. Dev only: open /?test, then
// (await import('/tools/pilot.js')).
const {game, player, cam, keys, flies, leap, T} = window
export const seedRandom = n => { let s = n * 7919 % 2147483647 || 1; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647 }
const d = new T.Vector3(), wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
export function pilot({range = .088, skill = 1} = {}) {
  let wait = 0, down = 0, goal = null, chase = 0
  return dt => {
    keys.delete('KeyW'); keys.delete('ShiftLeft')
    if (game.over || game.screen !== 'play') { if (down) leap(false); down = 0; return }
    wait -= dt; chase += dt
    if (!goal?.alive || goal.trip < 1 || chase > 7) { goal = null; chase = 0; let best = 9; for (const f of flies.flies) if (f.alive && f.trip >= 1) { const k = f.pos.distanceTo(player.pos) + Math.abs(f.pos.y - player.pos.y); if (k < best) { best = k; goal = f } } }
    if (!goal) { if (down) leap(false); down = 0; return }
    if (player.leaping) return
    d.subVectors(goal.pos, player.pos); const off = wrap(Math.atan2(-d.x, -d.z) - cam.yaw), far = d.length(); cam.yaw += off * (1 - Math.exp(-dt * 6 * skill)); cam.free = 1
    if (down) { if ((down += dt) > .3 / skill) { leap(false); down = 0; wait = .4 / skill } return }
    if (player.mode === 'ground' && wait < 0 && Math.abs(off) < .12 && (game.prey === goal && far < range + .012 || chase > 6)) { leap(true); down = dt; return }
    keys.add('KeyW'); if (far < .125 && far > range * .8) keys.add('ShiftLeft')
  }
}
