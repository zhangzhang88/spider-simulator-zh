import './style.css'
import * as T from 'three'
import {createLens} from './lens.js'
import {loadLevel, loadWorld} from './world.js'
import {createStage, createDawn, levelGround} from './stage.js'
import {createSpider, RIDE} from './spider.js'
import {createPlayer, ballistics, START} from './player.js'
import {createSilk} from './silk.js'
import {createFlies} from './flies.js'
import {createSwatter} from './swatter.js'
import {createAudio} from './audio.js'
import {createInput} from './input.js'
import {$, swap, flow, bump, toast, hint, floater, createLab, createMarks} from './hud.js'
import {createArc, createCrumbs, createDust} from './effects.js'
import {screen as hairScreen, turn} from './hair.js'
import {blockers, field} from './light.js'
import {createSun} from './sun.js'
import {createView} from './view.js'
import {createCamera} from './camera.js'
import {createRemains} from './crushed.js'
import {createRoom} from './room.js'
import {createMirror, mirror} from './mirror.js'
import {NOTES, found, find, told} from './notes.js'
import {createTubes, glance, story} from './show.js'
import {createOrbit} from './orbit.js'
import {blank, take, run, fade, hunted, ROUND, DODGE} from './round.js'
import {createWait} from './wait.js'
import {LOOK, files} from './phone.js'

const V = T.Vector3, {clamp, lerp, smoothstep, damp} = T.MathUtils
const query = new URLSearchParams(location.search), TEST = import.meta.env.DEV && query.has('test'), coarse = matchMedia('(pointer:coarse)').matches
if (TEST) { window.errs = []; for (const k of ['error', 'warn']) { const f = console[k]; console[k] = (...a) => { errs.push(a.map(String).join(' ').slice(0, 1500)); f(...a) } } }
const scene = new T.Scene(), camera = new T.PerspectiveCamera(58, 1, .0035, 14)
const audio = createAudio(), orbit = createOrbit(), cam = createCamera(camera, orbit)
const daylight = createSun(), {sun, close, lights} = daylight, wait = createWait()
let eyesight, lens, world, spider, player, silk, flies, swatter, view, remains, dust, crumbs, arc, net = null // net: only at a shared table, see src/net

// ---------------------------------------------------------------- interface
const store = {get() { try { return Number(localStorage.getItem('spider-best')) || 0 } catch { return this.v || 0 } }, set(v) { this.v = v; try { localStorage.setItem('spider-best', v) } catch {} }}

// ---------------------------------------------------------------- state
const game = {screen: 'loading', note: 0, nest: new V(), ...blank()}
const watch = new T.Vector2(), watchTo = new T.Vector2(), gaze = new T.Vector2(), gazeTo = new T.Vector2(), movers = Array.from({length: 8}, () => new T.Vector3())
const input = new T.Vector2()
let clock = 0, last = 0, wasStep = 0
const tmp = new V(), tmp2 = new V(), spin = new V(), at = new V()

function setScreen(name) { if (name !== game.screen && game.screen !== 'loading') { orbit.home(); cam.settle = 0 } game.screen = name; document.body.dataset.screen = name; $('#hud').inert = name !== 'play'; $('#menu').inert = name === 'play' || name === 'notes'; $('#notes').inert = name !== 'notes' }
function begin() {
  if (wait.failed) { location.reload(); return }
  if (!flies || game.screen === 'play') return
  if (game.screen === 'pause') { setScreen('play'); hands.lock(); return }
  player.reset(); flies.reset(); swatter.reset(); silk.clear(); spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation); spider.whole(); spider.plant(player.surface)
  Object.assign(game, blank(), {had: found().size}); view.reset(); cam.hold = cam.drift = 0; game.nest.copy(player.pos)
  cam.yaw = Math.atan2(-START.look.x, -START.look.z); cam.pitch = .2; $('#points').textContent = '0'; $('#combo').classList.remove('on'); $('#clock').classList.remove('late')
  setScreen('play'); hands.lock(); audio.play('go')
  hint(''); game.lesson = lessons.done() ? 0 : 1e-6; game.stage = readAt = 0
}
function restart() { if (game.screen !== 'pause') return; setScreen('menu'); begin() }
// The first round teaches. One thing at a time, said when it is needed. The clock waits for the first catch, for 40 seconds at most.
const lessons = {done() { try { return this.v || localStorage.getItem('spider-taught') === '1' } catch { return this.v } }, pass() { this.v = true; try { localStorage.setItem('spider-taught', '1') } catch {} }}
function coach(real, nearest) {
  if (!game.lesson || game.over) return
  game.lesson += real
  if (game.caught) { game.lesson = 0; lessons.pass(); hint('抓到了！趁闹钟还没响，再多抓几只', 4200); return }
  if (player.charging) game.stage = 3
  else if (player.mode === 'ground') game.stage = game.walked < .05 ? 0 : nearest < (game.stage === 2 ? .15 : .11) ? 2 : 1
  else return
  game.scared = Math.max(0, (game.scared || 0) - real)
  if (game.scared && game.stage < 3 && game.stage) hint(coarse ? '它听见你了，轻轻推' : '它听见你跑动了，按住 Shift 慢慢靠近', 0)
  else hint([coarse ? '左手拇指爬行，右手拇指看向四周' : 'WASD 爬行，鼠标看向四周', '跟着小箭头找到苍蝇', coarse ? '够近了，按住「扑」蹲下蓄力' : '够近了，按住空格蹲下蓄力', player.prey ? '锁定了，松开！' : '转动方向，直到锁定一只苍蝇'][game.stage], 0)
}
function pause() { if (game.screen !== 'play' || game.over) return; menu('pause', '一动', '不动', '蜘蛛最擅长这个了。', '继续') }
function menu(kind, a, b, text, label, results) {
  setScreen(kind); hands.clear(); game.look = 0; count(); player?.calm(); document.exitPointerLock?.()
  $('#menu').classList.add('round')
  flow($('#menu'), () => {
    swap($('#titleA'), a); swap($('#titleB'), b); swap($('#story'), text); swap($('#label'), label)
    $('#again').hidden = kind !== 'pause'
    const r = $('#results'); r.classList.toggle('show', !!results)
    if (results) r.innerHTML = results.map(([k, v], i) => `<div style="--i:${i}"><dt>${k}</dt><dd>${v}</dd></div>`).join('')
  })
}
function finish(reason) {
  if (game.over) return
  game.over = 1e-6; game.reason = reason; hint(''); player.calm()
}
// On Open Web Arcade the best round goes on the leaderboard. Anywhere else this does nothing.
const report = checkpoint => { if (game.score && !net) window.OWA?.score?.(game.score, checkpoint ? {unit: 'pts', checkpoint} : {unit: 'pts'}) }
function results() {
  report()
  const top = !net && game.score > store.get(); if (top) store.set(game.score)
  const swat = game.reason === 'swat'
  menu('over', swat ? '被拍' : '早安', swat ? '扁了' : '', swat ? '它的血压没了，腿都蜷了起来。看到红圈出现时要赶紧跳开。' : '闹钟响了，巨人们醒来了。', '再来一局',
    [[top ? '新纪录' : '得分', game.score.toLocaleString('zh-CN')], ...(top || !store.get() ? [] : [['最高分', store.get().toLocaleString('zh-CN')]]), ['苍蝇', game.caught], ...(found().size > game.had ? [['新知识', found().size - game.had]] : []), ['最远一跳', (game.longest * 100).toFixed(1) + ' 厘米']])
  if (game.fresh) { game.note = NOTES.indexOf(game.fresh); bump($('#have')) }
}
function caught(p, air = player.mode === 'air' && player.leaping) {
  const far = Math.hypot(p.x - player.launch.x, p.z - player.launch.z), {points, record} = take(game, air, far)
  $('#points').textContent = game.score.toLocaleString('zh-CN'); bump($('#points')); $('#combo').textContent = '×' + game.combo; $('#combo').classList.toggle('on', game.combo > 1); if (game.combo > 1) bump($('#combo'))
  floater(p, '+' + points, camera); audio.play('snap', game.combo); if (air) learn('ruler')
  if (record) toast(`最远一跳：${(far * 100).toFixed(1)} 厘米`); else if (game.combo === 5) toast('大餐一顿')
  if (game.caught === 8) learn('many')
}

// ---------------------------------------------------------------- learning
const count = () => { $('#have').textContent = found().size + '/' + NOTES.length }
const cards = []; let cardTimer = 0, readAt = 0
// A card is for a quiet moment: some seconds after the last one, and not while it aims, leaps or has to run. What
// does not get its turn is in the notebook all the same.
const READ = 8000, PAUSE = 12000
const quiet = () => performance.now() > readAt && !player.charging && player.mode === 'ground' && swatter.phase === 'away' && !game.over
function learn(id) {
  const n = find(id); if (!n) return
  game.fresh = n; count(); cards.push(n); if (!cardTimer) nextCard()
}
// One card at a time: the old one leaves before the next comes in.
function nextCard() {
  const c = $('#card'), was = c.classList.contains('on'); c.classList.remove('on'); cardTimer = 0
  if (was) { cardTimer = setTimeout(nextCard, 450); return }
  if (game.screen !== 'play') cards.length = 0 // it is in the notebook anyway
  if (cards.length > 2) cards.splice(0, cards.length - 2)
  if (cards.length && (!quiet() || innerWidth < innerHeight && ($('#toast').classList.contains('on') || $('#hint').classList.contains('on')))) { cardTimer = setTimeout(nextCard, 300); return } // on a tall screen they share one spot
  const n = cards.shift(); if (!n) return
  $('#cardFigure').textContent = n.figure; $('#cardTitle').textContent = n.title; $('#cardText').textContent = n.text
  game.calm = 0; c.classList.add('on'); audio.play('note'); cardTimer = setTimeout(nextCard, READ); readAt = performance.now() + READ + PAUSE
}
// Now and then, when nothing is going on, one turns up by itself. Who has them all sees an old one again, once a round.
const again = new Set()
function chat(dt, nearest) {
  if (game.lesson || cardTimer || swatter.phase !== 'away' || player.mode !== 'ground' || player.charging || nearest < .07 || game.time < 12) return
  if ((game.calm += dt) < (game.told ? 22 : 9)) return
  const fresh = NOTES.filter(n => n.quiet && !found().has(n.id)); game.calm = 0
  if (fresh.length) { game.told++; learn(fresh[Math.floor(Math.random() * fresh.length)].id); return }
  if (game.told) return
  const old = NOTES.filter(n => found().has(n.id) && !again.has(n.id)); if (!old.length) { again.clear(); return }
  const n = old[Math.floor(Math.random() * old.length)]; game.told++; again.add(n.id); cards.push(n); nextCard()
}
function openNotes() { if (game.screen === 'play' || game.screen === 'loading') return; game.from = game.screen; setScreen('notes'); page(game.note) }
function closeNotes() { setScreen(game.from === 'pause' ? 'pause' : game.from || 'menu') }
function page(i) {
  orbit.home(); cam.settle = cam.side = 0; game.note = i = (i + NOTES.length) % NOTES.length; const n = NOTES[i], open = found().has(n.id)
  flow($('#notes'), () => { swap($('#page'), `观察笔记 第 ${i + 1} 条 / 共 ${NOTES.length} 条`); swap($('#figure'), open ? n.figure : ''); swap($('#fact'), open ? n.title : '还没找到'); swap($('#words'), open ? told(n) : n.how); swap($('#source'), open ? n.source : ''); $('#notes').classList.toggle('locked', !open) })
  ;[...$('#marks').children].forEach((b, k) => { b.classList.toggle('now', k === i); b.classList.toggle('have', found().has(NOTES[k].id)); b.setAttribute('aria-selected', k === i) })
}
NOTES.forEach((n, i) => { const b = document.createElement('button'); b.setAttribute('role', 'tab'); b.setAttribute('aria-label', '笔记 ' + (i + 1)); b.append(document.createElement('i')); b.onclick = () => page(i); $('#marks').append(b) })
$('#open').onclick = openNotes; $('#again').onclick = restart; $('#back').onclick = closeNotes; $('#prev').onclick = () => page(game.note - 1); $('#next').onclick = () => page(game.note + 1)
count(); document.body.classList.toggle('arcade', !!window.OWA)
// The arcade's frame opens no new windows by itself: the page around it does it for the game.
if (window.OWA?.open) $('#maker').onclick = e => { e.preventDefault(); OWA.open($('#maker').href) }; else if (window.OWA) $('#maker').removeAttribute('href')

// ---------------------------------------------------------------- input
function leap(down) {
  $('#leap').classList.toggle('down', down)
  if (game.screen !== 'play' || game.over) return
  if (down) { player.press(); if (!game.lesson) hint('') } else player.release()
}
addEventListener('resize', () => { game.still = 0 })
function sound() { const on = audio.toggle(), b = $('#sound'); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? '关闭声音' : '打开声音') }
const hands = createInput({screen: () => game.screen, orbit, coarse, free: TEST, on: {
  begin, restart, pause, sound, leap, look: cam.turn, close: closeNotes, leaf: by => page(game.note + by), eyes: v => { game.look = v },
  point(x, y) { watchTo.set(x, y); game.watched = clock }
}})
$('#sound').onclick = sound; addEventListener('pointerdown', () => audio.start(), {once: true}); addEventListener('keydown', () => audio.start(), {once: true}); $('#pause').onclick = pause; $('#play').onclick = begin

// ---------------------------------------------------------------- loop
// After the landing the thread goes slack. It hangs a little where there is room under it, and never through a table.
function slacken() {
  const b = player.closest(tmp.copy(player.pos).addScaledVector(player.forward, -.0125), new V()); b.addScaledVector(player.up, .0004); let room = .003
  for (const t of [.25, .5, .75]) room = Math.min(room, player.closest(tmp.lerpVectors(player.tie, b, t), tmp2).distanceTo(tmp) * .6 - .0002)
  silk.leave(player.tie, b, Math.max(0, room), 3)
}
const events = {
  jump: () => { audio.play('jump'); game.idle = 0; game.film = FILM },
  land: (fell, leapt) => {
    audio.play('land', clamp(fell, .2, 1)); const d = Math.hypot(player.pos.x - player.launch.x, player.pos.z - player.launch.z)
    if (!leapt) return
    if (game.screen === 'play' && !game.over && player.launch.distanceTo(player.pos) > .008) { game.longest = Math.max(game.longest, d); learn('pump'); if (player.launch.y - player.pos.y > .035) learn('brake'); if (d > .05) learn('push') }
    slacken() },
  back: slacken,
  rescue: () => { toast('被安全丝救了'); if (found().has('line') && ++game.falls) learn('hang'); learn('line'); audio.play('thwip'); game.combo = 0; $('#combo').classList.remove('on') }
}
// A real pounce is over in about a tenth of a second, so it is shown the way it is
// studied: through a high-speed camera.
const FILM = 1 / 5, lab = createLab(Math.round(1 / FILM))
const swat = {
  lock: () => audio.play('lock'), swing: () => audio.play('swing'),
  hit({hit, saved, close}, p, floor) {
    audio.play('slam'); crumbs.burst(p, floor); const d = p.distanceTo(player.pos); game.shake = Math.max(game.shake, clamp(1.15 - d * 1.6, .25, 1))
    if (hit && !game.over) { finish('swat'); learn(found().has('curl') ? 'blue' : 'curl'); player.squash = 1; player.pin(); spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation); spider.root.updateMatrixWorld(true); remains.leave(spider.root.matrixWorld, player.closest, -RIDE); audio.play('squash') }
    else if (saved && !game.over) { toast('躲好了'); learn('nest') }
    else if (close && !game.over) { game.score += DODGE; $('#points').textContent = game.score.toLocaleString('zh-CN'); bump($('#points')); toast('好险 +' + DODGE); learn('hear') }
  }
}
function control(dt) {
  hands.way(input)
  if (game.over || game.screen !== 'play') input.set(0, 0)
  // Forward is away from the lens. While a direction is held it stays what it was, even if the view walks around something.
  if (input.length() < .1) { cam.hold = view.turn.x; cam.held.set(0, 0) } else if (cam.held.lengthSq() < .01 || Math.abs(cam.held.angleTo(input)) > .5) { cam.hold = view.turn.x; cam.held.copy(input) } else cam.hold += clamp(wrap(view.turn.x - cam.hold), -.35 * dt, .35 * dt)
  if (player.mode === 'ground') player.plan(input, cam.heading(), player.charging ? target() : null)
}
function rules(dt, real) {
  if (game.over) { const done = fade(game, real, dt); player.squash = game.reason === 'swat' ? 1 : 0; if (done && game.screen === 'play') results(); return }
  const {lapsed, ticked, shown, late, out} = run(game, dt)
  if (lapsed) $('#combo').classList.remove('on')
  if (ticked) { $('#time').textContent = shown; if (late) audio.play('tick'); $('#clock').classList.toggle('late', late) }
  $('#ring').style.strokeDashoffset = 1 - Math.max(0, game.time / ROUND)
  if (out) { learn('sleep'); finish('time'); audio.play('alarm'); toast('闹钟响了！', true, 1700); return }
  if (player.mode === 'ground') { game.walked += player.vel.length() * dt; if (player.up.y < -.6 && player.vel.length() > .03) learn('grip') }
  if (player.mode === 'ground' && player.up.y > .6 && player.pos.y > .1) learn('high')
  if (game.elapsed > 40 && !game.sent) { game.sent = true; report(true) }
  if (game.look && (game.seen += real) > 1.2) learn('window')
  const pace = hunted(game, dt, player.pos, () => swatter.phase === 'away' && player.mode === 'ground' && player.up.y > .5 && Math.abs(player.pos.x) < .86 && Math.abs(player.pos.z) < .48 && exposed())
  if (pace) { swatter.start(player.pos, pace); audio.play('warn'); toast('快跑！', true, 900) }
}
// The fly it is looking at: in range, near the middle of the view, nothing in the way.
function target() {
  let best = null, score = 1
  for (const f of flies.flies) if (f.alive && f.trip >= 1) {
    tmp.subVectors(f.pos, player.pos); const d = tmp.length(); if (d < .02 || !ballistics(Math.hypot(tmp.x, tmp.z), tmp.y)) continue
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(-tmp.x, -tmp.z) - cam.yaw), Math.cos(Math.atan2(-tmp.x, -tmp.z) - cam.yaw))), k = off / .6 + d * 2
    if (k > score || off > .6) continue
    ray.origin.copy(player.pos).addScaledVector(player.up, .004); ray.direction.subVectors(f.pos, ray.origin).normalize(); const h = world.bvh.raycastFirst(ray, T.DoubleSide); if (h && h.distance < d - .012) continue
    score = k; best = f
  }
  game.prey = best || (player.leaping ? game.prey : null)
  return best && at.copy(best.pos)
}
// Under a plate or between two books the swatter cannot reach.
const exposed = (at = player.pos) => { ray.origin.copy(at); ray.direction.set(0, 1, 0); const h = world.bvh.raycastFirst(ray, T.DoubleSide); return !h || h.distance > .3 }
const ray = new T.Ray(), UP = new V(0, 1, 0), wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
// What darkens the table under it: the two halves of the body, each foot, and the nearest flies.
function shadeGround() {
  const b = blockers.value, set = (i, p, r) => b[i].set(p.x, p.y, p.z, r)
  set(0, tmp.set(0, .2, 3.6).applyMatrix4(spider.root.matrixWorld), .0043); set(1, tmp.set(0, .2, -7.4).applyMatrix4(spider.root.matrixWorld), .0046)
  spider.legs.forEach((l, i) => set(2 + i, tmp.copy(l.foot).setY(l.foot.y + .9).applyMatrix4(spider.root.matrixWorld), .00095))
  const close = !flies ? [] : flies.flies.filter(f => f.g.visible && f.held <= 0).sort((p, q) => p.pos.distanceToSquared(player.pos) - q.pos.distanceToSquared(player.pos))
  for (let i = 0; i < 4; i++) close[i] ? set(10 + i, close[i].pos, .0024) : b[10 + i].set(0, -9, 0, 0)
}
const marks = createMarks(camera), interfaceMarks = near => marks(near, player, game.screen === 'play' && !game.over, game.screen === 'play' && player.mode === 'ground' && !player.charging && !!target())
const quat = new T.Quaternion()
let tubes = null // the eyes seen through the head, made when that page is first opened
const spinner = new V(), idleLook = new T.Vector2(), idle = new T.Vector2(), idle0 = new T.Vector2()
const seen = () => ({game, player, spider, view, bvh: world.bvh, clock})
function tick(real) {
  net?.step(real)
  if (game.screen === 'pause' && !net) {
    // Time stands still. The lens only finishes its move, then rests.
    audio.update({}); if ((game.still += real) < 2.5) { cam.frame(0, real, seen()); arc?.(real, player, game.screen === 'play'); interfaceMarks(null); expose(real, false) }
    return
  }
  game.still = 0
  if (!player.leaping || player.airTime > player.flight * 1.25) game.film = Math.min(1, game.film + real * 2.2 * (.15 + game.film))
  const dt = real * Math.min(game.slow, game.film); clock += dt
  const playing = game.screen === 'play'
  control(dt)
  if (playing) { if (game.over && game.reason === 'swat') player.vel.set(0, 0, 0); else player.update(dt, input, cam.heading()); rules(dt, real) }
  const moving = player.vel.length() > .02 || player.mode !== 'ground'; game.idle = moving ? 0 : game.idle + dt
  // Left alone, it turns around to see who is playing.
  const curious = playing && !game.over && !game.look && game.idle > 3.2
  if (curious) { tmp.subVectors(camera.position, player.pos); tmp.addScaledVector(player.up, -tmp.dot(player.up)).normalize(); const turn = player.forward.angleTo(tmp); if (turn > .06) { if (turn > 3) tmp.addScaledVector(tmp2.crossVectors(player.up, player.forward), .3); player.forward.lerp(tmp, 1 - Math.exp(-dt * 3.4)).normalize(); player.up && player.update(0, input, cam.yaw) } }
  const book = game.screen === 'notes', pose = book && NOTES[game.note].pose, intro = game.screen === 'menu' || game.screen === 'loading' || book && NOTES[game.note].id === 'eight', leaf = book && found().has(NOTES[game.note].id) ? NOTES[game.note].id : '', tale = story(leaf, real), wave = leaf === 'wave' ? tale.wave : intro ? (Math.sin(clock * .7) > .55 ? 1 : 0) : curious && game.idle > 4.6 && game.idle % 6 < 2.6 ? 1 : 0
  // To look at something a jumping spider turns its whole body, so it does that before the view moves in.
  game.facing = false
  if (playing && game.look && !game.over && player.mode === 'ground') { tmp.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw)); tmp.addScaledVector(player.up, -tmp.dot(player.up)); if (tmp.lengthSq() > .02) { const off = player.forward.angleTo(tmp.normalize()); game.facing = off < .7; if (off > .02) { if (off > 3) tmp.addScaledVector(tmp2.crossVectors(player.up, player.forward), .3); player.forward.lerp(tmp, 1 - Math.exp(-dt * 11)).normalize(); player.update(0, input, cam.yaw) } } else game.facing = true }
  if (curious && game.idle > 4) learn('eight'); if (curious && wave && game.idle > 6.6) learn('wave')
  // In the menu it looks at the pointer, and around the room when nothing moves.
  const alone = game.watched === undefined || clock - game.watched > 4, looking = glance(real, idleLook); if (alone) watchTo.set(looking.x * .9, -.1 + looking.y * .3)
  watch.lerp(watchTo, 1 - Math.exp(-real * (alone ? 13 : 8))); mirror.gaze.value.set(watch.x * .1 + Math.sin(clock * 4.3) * .05, -watch.y * .07)
  if (leaf === 'window') tubes ||= createTubes(spider.head); tubes?.update(real, leaf === 'window', mirror.gaze.value)
  idle.lerp(moving || player.charging ? idle0 : looking, 1 - Math.exp(-dt * 15))
  game.pose = damp(game.pose || 0, pose ? 1 : 0, 6, real)
  spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation)
  const flat = player.squash && (playing || game.screen === 'over' || game.screen === 'pause' || game.screen === 'notes' && NOTES[game.note].id === 'curl') ? 1 : 0; remains?.show(!!flat); if (flat) remains.update(dt)
  spider.update(dt, {grounded: player.mode === 'ground' || player.mode === 'push', push: player.mode === 'push', flight: player.airTime / Math.max(.02, player.flight), velocity: player.vel, surface: player.foothold, open: player.open, wave, near: player.near, climb: player.haul, curl: tale.curl, reach: tale.reach, twitch: tale.twitch, clean: !wave && !moving && !leaf && (intro || playing) && clock % 11 > 8.4 && (intro || game.idle > 1.5) ? 1 : 0, ready: Math.max(game.pose, tale.ready, player.charging ? smoothstep(player.ready, 0, .16) : 0), squash: flat, since: game.over, hold: flies ? flies.holding() : 0, crouch: clamp(Math.max(player.landing, player.charging ? smoothstep(player.ready, 0, .12) : 0, game.pose, tale.crouch), 0, 1), lookYaw: intro ? clamp(watch.x * .22 * Math.cos(orbit.yaw.x) + Math.sin(orbit.yaw.x) * .3, -.24, .24) : idle.x * .17, lookPitch: intro ? clamp(-.05 + watch.y * .09, -.14, .06) : idle.y * .05})
  if (player.mode === 'ground' && moving && playing && clock - wasStep > .055) { wasStep = clock; audio.play('step', clamp(player.vel.length() / .19, 0, 1)) }
  spider.root.updateMatrixWorld(true)
  let hunt = {near: null, nearest: 9}
  if (flies) { // the rest of the kitchen has arrived
    hunt = flies.update(dt, clock, playing && !game.over ? player.pos : spinner.set(0, -9, 0), {airborne: player.mode === 'air', speed: player.vel.length(), mouth: tmp.set(0, -3.3, 9.9).applyMatrix4(spider.head.matrixWorld), quat: spider.head.getWorldQuaternion(quat)}, caught, () => { game.scared = 2.6; if (!game.lesson) learn('fly'); if (!game.spooked++ && !game.lesson) hint(coarse ? '跑动会吓跑苍蝇，轻轻推' : '跑动会吓跑苍蝇，按住 Shift 慢慢靠近') })
    if (playing) { coach(real, hunt.nearest); if (!game.over) chat(real, hunt.nearest) }
    swatter.update(dt, player.pos, player.vel, player.mode === 'ground', swat)
    silk.follow(player, spinner.copy(spider.spinneret).applyMatrix4(spider.tail.matrixWorld), tmp.set(0, -2.6, 11).applyMatrix4(spider.root.matrixWorld))
    silk.update(dt, clock); crumbs.update(dt)
  }
  cam.frame(dt, real, seen()); arc?.(real, player, game.screen === 'play'); lab(real, player, game.screen === 'play' && !game.over)
  if (cam.first > .002) {
    // The retinas wander, then settle on the nearest fly in view.
    gazeTo.set(Math.sin(clock * 1.3) * .22, Math.sin(clock * 2.1) * .07); if (hunt.near) { tmp.copy(hunt.near.pos).applyMatrix4(camera.matrixWorldInverse); if (tmp.z < 0) { const x = Math.atan(tmp.x / -tmp.z), y = Math.atan(tmp.y / -tmp.z); if (Math.abs(x) < .45 && Math.abs(y) < .35 && clock % 5 > 1.2) gazeTo.set(x, y) } }
    gaze.lerp(gazeTo, 1 - Math.exp(-real * 7))
    movers.forEach(m => { m.z *= Math.exp(-real * 5) })
    let k = 0; for (const f of flies.flies) if (k < 7 && f.alive && f.trip < 1) { tmp.copy(f.pos).project(camera); if (tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1) movers[k++].set(tmp.x / 2 + .5, tmp.y / 2 + .5, 1) }
    if (swatter.phase !== 'away') { tmp.copy(swatter.at).project(camera); if (tmp.z < 1) movers[7].set(tmp.x / 2 + .5, tmp.y / 2 + .5, 3) }
  }
  // The close shadow map follows the action.
  tmp.copy(player.pos); if (swatter && swatter.phase !== 'away') tmp.lerp(swatter.at, .3)
  daylight.follow(tmp, playing || game.screen === 'over' ? .13 : .055)
  dust.time.value = clock; dust.open.value = field.settled.value; dust.map.value = sun.shadow.map?.texture; dust.matrix.value.copy(sun.shadow.matrix)
  hairScreen.value.set(...lens.size())
  // From straight behind only the two rear eyes show, and they are small.
  tmp.subVectors(camera.position, player.pos).normalize(); eyesight.update(tmp.dot(player.forward) > -.35)
  shadeGround(); interfaceMarks(hunt.near); audio.update({fly: hunt.nearest, level: playing ? clamp(game.combo / 5 + (player.charging ? .3 : 0), .15, 1) : 0})
  expose(real, playing)
}
function expose(real, playing) {
  const speed = player.leaping ? 0 : clamp((player.vel.length() - .7) * .9, 0, 1)
  close.shadow.radius = turn.value = (turn.value + 1) % 32
  lens.render({time: clock, near: cam.near, far: cam.far, aperture: cam.open, fade: 1 - smoothstep(cam.dawn = Math.min(1, (cam.dawn || 0) + real / 1.1), 0, 1), speed: playing ? speed : 0, exposure: adapt(real), grey: game.screen === 'play' || game.screen === 'over' ? game.grey : 0, eyes: smoothstep(cam.first || 0, .35, .95), gaze, movers, animal: spider, mist: field.settled.value})
}
const EXPOSURE = Number(query.get('ev')) || .8
// Eyes open up in the shade.
let iris = 1
function adapt(real) {
  ray.origin.copy(player.pos).addScaledVector(player.up, .003); ray.direction.copy(world.sunDir); const shade = world.bvh.raycastFirst(ray, T.DoubleSide) ? 1 : 0
  ray.direction.copy(UP); const roof = shade && world.bvh.raycastFirst(ray, T.DoubleSide), open = roof && roof.distance < .2 ? 3 : shade ? 1.8 : 1
  iris = damp(iris, open, shade ? 1.6 : 3, real); return EXPOSURE * iris
}
// A graphics reset wipes every picture on the card. The game waits, then takes them again and fades back in.
let room = null, lost = false
const frame = () => new Promise(r => requestAnimationFrame(r)), steady = async () => { while (lost) await frame() } // nothing may be drawn before the pictures are back
function survive(canvas) {
  let given = 0, turn = 0
  canvas.addEventListener('webglcontextlost', () => { lost = true; turn++; clearTimeout(given); given = setTimeout(() => { if (lost) stuck('显卡停了，没能恢复过来。') }, 6000) })
  canvas.addEventListener('webglcontextrestored', async () => {
    clearTimeout(given); const mine = ++turn
    try { await world.send?.() } catch (e) { console.error(e); if (mine === turn) stuck('厨房的画面没能恢复过来。'); return }
    if (mine !== turn) return // it happened again meanwhile
    lost = false; cam.dawn = game.still = 0; eyesight?.forget(); lens.forget(); room?.picture() // picture last: if it fails, the round still goes on
  })
}
// One bad frame must not end the game: the next is asked for first. Half a second of nothing else is told to the player.
let faults = 0, awake = false // the spider can be drawn
function loop(now) {
  requestAnimationFrame(loop); const ms = now - last; last = now
  if (window.__manual || lost || faults > 30) return
  try {
    if (game.screen === 'loading') wait.step(Math.min(.1, ms / 1000))
    if (!awake) return
    dawn?.step(Math.min(.05, ms / 1000), wait.all); tick(Math.min(.05, ms / 1000)); faults = 0
    if (ms < 200 && dawn?.done && (game.screen === 'play' || game.screen === 'menu')) lens.adapt(ms)
  } catch (e) { console.error(e); if (++faults > 30) stuck('厨房里出了点问题。') }
}
function stuck(why) {
  if (wait.failed) return
  if (game.screen !== 'over') { report(); if (!net && game.score > store.get()) store.set(game.score) }
  wait.fail(); $('#go').classList.add('up')
  menu('over', '卡住', '了', why + ' 你的最高分还好好保存着。', '重新加载')
}

let dawn = null
async function start() {
  requestAnimationFrame(t => { last = t; loop(t) })
  lens = createLens($('#world'), scene, camera, sun); survive($('#world'))
  const {renderer} = lens, level = await loadLevel(), total = files(LOOK).reduce((sum, f) => sum + __SIZES__[f], 0)
  // First the spider, alone, on a level bit of nothing.
  world = {bvh: levelGround(), sunDir: new V(...level.sun).normalize()}
  daylight.rise(world.sunDir, level.sunEnergy, LOOK); const stage = createStage(scene, START.at); scene.add(...lights)
  const coming = loadWorld(level, renderer, n => { wait.bytes = Math.min(1, n / total) }, late => { wait.late = late })
  room = createRoom(renderer, scene, sun)
  spider = createSpider({density: Number(query.get('fur')) || (coarse ? .45 : 1)}); scene.add(spider.root); eyesight = createMirror(renderer, scene, spider, sun)
  player = createPlayer(world.bvh, events); player.reset(); view = createView(world.bvh); dust = createDust(scene); dawn = createDawn(scene, sun, stage)
  spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation); spider.whole(); spider.plant(player.surface)
  await lens.warm(scene); awake = true

  // Then the kitchen, built out of sight. Its shapes come first. While the pictures are on their way, all shaders are built
  // and everything is drawn once where nobody sees it. Everyone else at the table waits outside until their own shaders are ready.
  world = {...world, ...await coming.shape}; wait.jobs.read = 1
  const bvh = world.bvh, scenery = [world.scene, ...lights], here = new Set(scene.children)
  const parts = {remains: createRemains(scene), silk: createSilk(scene), flies: createFlies(scene, bvh), swatter: createSwatter(scene, bvh), crumbs: createCrumbs(scene), arc: createArc(scene)}
  const guests = scene.children.filter(o => !here.has(o)), shown = guests.filter(o => o.visible); for (const o of guests) o.visible = false
  const looks = coming.looks.then(async l => { Object.assign(world, l); await steady(); let since = performance.now(); await l.send(async () => { if (performance.now() - since > 4) { await frame(); since = performance.now() } }, n => { wait.jobs.sent = n }) }); looks.catch(() => {})
  const sky = await coming.sky; await steady(); await sky.fill()
  const pause = async () => { await frame(); await steady() }, drawn = roots => { const list = []; for (const r of roots) r.traverse(o => { if (o.isMesh || o.isLine || o.isPoints) list.push(o) }); return list }
  world.scene.visible = false; scene.add(world.scene)
  await lens.warm(scene, n => { wait.jobs.shaders = n }, pause)
  const kitchen = drawn([world.scene]), others = drawn(guests), all = kitchen.length + others.length; let done = 0; const tell = () => { wait.jobs.tried = ++done / all }
  await lens.rehearse(kitchen, lights, sky.texture, pause, {tell}); await lens.rehearse(others, lights, sky.texture, pause, {tell, shadows: true})
  await looks; await steady()
  await dawn.close(); await steady()
  for (const o of shown) o.visible = true
  world.scene.visible = true; world.show(scene); const dark = room; room = createRoom(renderer, scene, sun, undefined, scenery); dark.dispose(); eyesight.forget()
  player = createPlayer(bvh, events); player.reset(); view = createView(bvh); ({remains, silk, flies, swatter, crumbs, arc} = parts); flies.reset(START.at)
  if (query.has('room')) try { net = (await import('./net/join.js')).join({room: query.get('room'), dev: import.meta.env.DEV, game, scene, camera, bvh, player, flies, swatter, caught, toast, audio, exposed: at => exposed(at), coarse}); ({flies, swatter} = net) } catch (e) { console.error(e); toast('连不上这张桌子，先独自捕猎', true, 5000) }
  dawn.open(); setScreen('menu'); wait.done()
  // Sharper pictures slide in one by one, slower while somebody plays.
  const rest = ms => new Promise(r => setTimeout(r, ms)); rest(1500).then(() => world.sharpen(async () => { await rest(game.screen === 'play' ? 120 : 30); await frame() })).catch(e => console.info('It stays a little softer:', e.message))
  if (TEST) Object.assign(window, {net, view, orbit, audio, game, player, cam, camera, lens, scene, swatter, flies, spider, silk, tick, input, keys: hands.keys, leap, learn, page, openNotes, NOTES, begin, T, world, sun, close})
  if (TEST) window.setClock = v => { clock = v; wasStep = 0 }
  if (TEST) window.shot = (p, l, fov = 60, focus = .1, ev = EXPOSURE, ap = 1) => { window.__manual = 1; camera.position.set(...p); camera.up.set(0, 1, 0); camera.lookAt(...l); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); lens.render({time: 1, near: focus - .005, far: focus + .005, aperture: ap, exposure: ev}) }
}
start().catch(e => {
  console.error(e); wait.fail(); $('#play').onclick = () => location.reload()
  flow($('#menu'), () => { swap($('#label'), '重试'); swap($('#story'), '厨房没能加载出来。这个游戏需要 WebGL 2 和正常的网络连接。') })
})
