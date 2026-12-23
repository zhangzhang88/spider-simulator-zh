// Keys, mouse, touch and stick. This only finds out what the player wants and passes it on through `on`; the game decides what comes of it.
import {Vector2} from 'three'
import {$} from './hud.js'

// screen() names the one that is open. `free`: the mouse is never caught, for tests.
export function createInput({screen, orbit, coarse, free, on}) {
  const keys = new Set(), stick = new Vector2(); let dragging = null
  const lock = () => { if (!coarse && !free) try { $('#world').requestPointerLock?.()?.catch?.(() => {}) } catch {} }
  addEventListener('keydown', e => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && (screen() === 'play' || !document.activeElement?.matches('button'))) e.preventDefault()
    if (e.repeat) return
    keys.add(e.code)
    if (e.code === 'KeyM') on.sound()
    else if (screen() === 'notes') { if (e.code === 'ArrowLeft') on.leaf(-1); else if (e.code === 'ArrowRight') on.leaf(1); else if (e.code === 'Escape') on.close() }
    else if (screen() === 'play') { if (e.code === 'Space') on.leap(true); else if (e.code === 'KeyE') on.eyes(1); else if (e.code === 'Escape' || e.code === 'KeyP') on.pause() }
    else if (screen() === 'pause' && e.code === 'KeyR') on.restart()
    else if ((screen() === 'menu' || screen() === 'loading') && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) orbit.push(e.code === 'ArrowLeft' ? -2.4 : 2.4)
    else if ((e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR' && screen() === 'over') && !$('#play').disabled && document.activeElement !== $('#play') && !document.activeElement?.matches('#sound,#open,#again')) on.begin()
  })
  addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space') on.leap(false); if (e.code === 'KeyE') on.eyes(0) })
  { const b = $('#eyes'), hold = down => { b.classList.toggle('down', down); on.eyes(down ? 1 : 0) }; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); hold(true) }); b.addEventListener('lostpointercapture', () => hold(false)) }
  const away = () => { keys.clear(); on.eyes(0); on.pause(); on.leap(false) } // paused first, or letting go would leap
  addEventListener('blur', away)
  document.addEventListener('visibilitychange', () => { if (document.hidden) away() }) // a phone does not always say blur
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && screen() === 'play' && !coarse && !free) on.pause() })
  addEventListener('pointermove', e => { on.point(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); if (screen() !== 'play') return; if (document.pointerLockElement) on.look(e.movementX, e.movementY, .0023); else if (dragging && dragging.id === e.pointerId) { on.look(e.clientX - dragging.x, e.clientY - dragging.y, coarse ? .006 : .004); dragging.x = e.clientX; dragging.y = e.clientY } })
  // In the menu and the notebook a drag anywhere but on a button turns the animal.
  const lobby = () => ['menu', 'loading', 'notes', 'over'].includes(screen())
  addEventListener('pointerdown', e => { if (!lobby() || e.button || e.target.closest?.('button,a')) return; orbit.grab(e); document.body.classList.add('turning') })
  addEventListener('pointermove', e => orbit.move(e))
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { orbit.drop(e); if (!orbit.held()) document.body.classList.remove('turning') })
  addEventListener('blur', () => { orbit.release(); document.body.classList.remove('turning') })
  addEventListener('wheel', e => { if (lobby()) orbit.closer(-e.deltaY * (e.deltaMode ? 16 : 1) * .0016) }, {passive: true})
  $('#world').addEventListener('pointerdown', e => { if (screen() !== 'play') return; if (!coarse && !document.pointerLockElement) lock(); dragging = {id: e.pointerId, x: e.clientX, y: e.clientY} })
  addEventListener('pointerup', e => { if (dragging?.id === e.pointerId) dragging = null })
  const pad = $('#stick'), nub = pad.firstElementChild
  const steer = e => { const r = pad.getBoundingClientRect(); stick.set((e.clientX - r.left - r.width / 2) / 40, -(e.clientY - r.top - r.height / 2) / 40).clampLength(0, 1); nub.style.transform = `translate(${stick.x * 34}px,${-stick.y * 34}px)` }
  pad.addEventListener('pointerdown', e => { pad.setPointerCapture(e.pointerId); steer(e) }); pad.addEventListener('pointermove', e => { if (pad.hasPointerCapture(e.pointerId)) steer(e) }); pad.addEventListener('lostpointercapture', () => { stick.set(0, 0); nub.style.transform = '' })
  $('#leap').addEventListener('pointerdown', e => { e.preventDefault(); $('#leap').setPointerCapture(e.pointerId); on.leap(true) }); $('#leap').addEventListener('lostpointercapture', () => on.leap(false))
  const down = (a, b) => keys.has(a) || keys.has(b) ? 1 : 0
  return {
    keys, lock,
    // Everything let go, when a menu opens.
    clear() { keys.clear(); stick.set(0, 0) },
    // Which way to walk, x right and y ahead, 1 at most. Shift stalks.
    way(out) { out.set(down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'), down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown')).add(stick).clampLength(0, 1); return keys.has('ShiftLeft') || keys.has('ShiftRight') ? out.multiplyScalar(.28) : out }
  }
}
