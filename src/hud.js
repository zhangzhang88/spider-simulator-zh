// Everything written over the picture: how words change, short messages, the leap panel and the markers.
import * as T from 'three'
import {G} from './player.js'
import {JUMPS} from './notes.js'

export const $ = s => document.querySelector(s)
const {clamp} = T.MathUtils
const places = new Map()
// The old words leave upward while the new ones spring in, so no text is ever replaced between two frames.
export function swap(el, text) {
  if (el.textContent === text) return
  const spot = places.get(el) || el, room = el.closest('#menu,#notes')
  if (el.textContent.trim() && el.offsetParent && (!room || getComputedStyle(room).opacity > .1)) {
    const old = document.createElement('div'), look = getComputedStyle(el); old.textContent = el.textContent; old.className = 'gone'; old.setAttribute('aria-hidden', 'true')
    for (const k of ['font', 'letterSpacing', 'color', 'textShadow', 'textWrap', 'whiteSpace', 'textAlign']) old.style[k] = look[k]
    Object.assign(old.style, {left: spot.offsetLeft + 'px', top: spot.offsetTop + 'px', width: Math.ceil(spot.offsetWidth) + 1 + 'px'}); el.offsetParent.append(old); setTimeout(() => old.remove(), 200)
  }
  const button = el.closest('button'), wide = button?.offsetWidth
  button?.stretch?.cancel(); el.textContent = text // from wherever the last change had got to
  if (wide && button.offsetWidth !== wide) button.stretch = button.animate([{width: wide + 'px'}, {width: button.offsetWidth + 'px'}], {duration: 520, easing: SPRING}) // a button is always as wide as its words
  el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap')
}
// Whatever moves because something above it grew or shrank glides to its new place.
const SPRING = 'linear(0,.009,.035 2.1%,.141 4.4%,.723 12.9%,.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,.991,.977 51%,.974 53.8%,.975 57.1%,.997 69.8%,1.003 76.9%,1)'
export function flow(box, change) {
  const kids = [...box.children], top = e => e.offsetTop, size = box.offsetHeight, middle = innerWidth > innerHeight, was = kids.map(e => e.offsetParent ? top(e) : null)
  for (const e of box.querySelectorAll('[id]')) places.set(e, {offsetLeft: e.offsetLeft, offsetTop: e.offsetTop, offsetWidth: e.offsetWidth})
  change(); places.clear(); const grew = box.offsetHeight - size, shift = middle ? grew / 2 : grew
  for (const e of box.querySelectorAll('.gone')) e.style.top = parseFloat(e.style.top) + shift + 'px' // the box itself moved
  kids.forEach((e, i) => { if (was[i] === null || !e.offsetParent) return; const d = was[i] - top(e) + shift; if (Math.abs(d) > 1) e.animate([{translate: `0 ${d}px`}, {translate: '0 0'}], {duration: 620, easing: SPRING}) })
}
export function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump') }
let toastTimer, hintTimer
export function toast(text, bad = false, ms = 1100) { const t = $('#toast'); t.textContent = text; t.classList.toggle('low', $('#card').classList.contains('on')); t.classList.toggle('bad', bad); t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms) }
// One line at a time: the old one leaves before the next comes in. `ms` = 0 keeps it until something else is said.
let said = ''
export function hint(text, ms = 5200) {
  const h = $('#hint'), was = h.classList.contains('on'); if (text === said && was) return
  said = text; clearTimeout(hintTimer); h.classList.remove('on'); if (!text) return
  hintTimer = setTimeout(() => { h.textContent = text; h.classList.add('on'); if (ms) hintTimer = setTimeout(() => { said = ''; h.classList.remove('on') }, ms) }, was ? 220 : 0)
}
// A few words that rise from a place in the kitchen.
export function floater(p, text, camera) { const v = p.clone().project(camera), b = document.createElement('b'); b.textContent = text; b.style.left = clamp(v.x * 50 + 50, 6, 92) + '%'; b.style.top = clamp(50 - v.y * 50, 12, 84) + '%'; $('#floaters').append(b); b.onanimationend = () => b.remove() }
// The launch, live: the same numbers the physics is about to use.
export function createLab(slowed) {
  const el = $('#lab'), state = {jumps: 0, labTime: 0}
  return (real, player, playing) => {
    const live = playing && (player.charging || player.leaping)
    state.labTime = live ? 1.8 : Math.max(0, state.labTime - real); const on = playing && state.labTime > 0
    if (on !== state.labOn) { state.labOn = on; el.classList.toggle('on', on) }
    if (!live) { state.aimed = false; if (on) swap($('#labTitle'), '已落地'); return }
    if (!state.aimed) { state.aimed = true; swap($('#why'), JUMPS[state.jumps++ % JUMPS.length]) }
    const v = player.leap.length(), a = player.leaping ? player.angle : Math.asin(clamp(player.leap.y / Math.max(v, 1e-4), -1, 1)), from = player.leaping ? player.launch : player.pos, gap = Math.hypot(player.aim.x - from.x, player.aim.z - from.z)
    swap($('#labTitle'), player.leaping ? `放慢 ${slowed} 倍` : player.prey ? '已锁定' : '瞄准中')
    $('#gap').textContent = `${(gap * 100).toFixed(1)} 厘米`; $('#speed').textContent = `${v.toFixed(2)} 米/秒`; $('#angle').textContent = `${Math.round(a * 180 / Math.PI)}°`
    $('#air').textContent = `${Math.round((player.mode === 'air' ? Math.min(player.airTime, player.flight) : player.flight) * 1000)} 毫秒`
    const c = Math.cos(a); $('#path').textContent = c > .2 ? `y = ${Math.tan(a).toFixed(2)}x − ${(G / (2 * v * v * c * c)).toFixed(1)}x²` : ''
  }
}
// Where the leap lands, and the way to the nearest fly.
export function createMarks(camera) {
  const ret = $('#reticle'), prey = $('#prey'), tmp = new T.Vector3(); let close = false
  return (near, player, playing, inRange) => {
    if (inRange !== close) { close = inRange; prey.classList.toggle('close', inRange) }
    const showR = playing && player.charging
    if (showR) { tmp.copy(player.aim).project(camera); if (tmp.z < 1) ret.style.transform = `translate(${(tmp.x * 50 + 50) * innerWidth / 100}px,${(50 - tmp.y * 50) * innerHeight / 100}px)` }
    ret.style.setProperty('--s', showR ? 1 : .4); ret.style.setProperty('--o', showR ? 1 : 0)
    if (near && playing) {
      tmp.copy(near.pos).project(camera); let x = tmp.x, y = tmp.y; const behind = tmp.z > 1; if (behind) { x = -x; y = -Math.abs(y) - 1 }
      const off = behind || Math.abs(x) > .93 || Math.abs(y) > .86; let r = 0
      if (off) { const k = Math.max(Math.abs(x) / .92, Math.abs(y) / .8, 1e-3); x /= k; y /= k; r = Math.atan2(-x * innerWidth, -y * innerHeight) * 180 / Math.PI }
      prey.style.transform = `translate(${(x * 50 + 50) * innerWidth / 100}px,${(50 - y * 50) * innerHeight / 100}px)`; prey.style.setProperty('--r', (off ? r : 0) + 'deg'); prey.style.setProperty('--o', 1)
    } else prey.style.setProperty('--o', 0)
  }
}
