// Opens the built game in a real browser, plays a little and fails on any error. Run `npm run build` first.
// Drawing is swapped for a counter: without a graphics card it would take minutes. Shaders are still built.
// CHROME=/path/to/chrome picks the browser, otherwise it is the installed Chrome.
import {chromium} from 'playwright-core'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {NOTES, told} from '../src/notes.js'

const server = await preview({preview: {port: 5197}, logLevel: 'warn'}), url = server.resolvedUrls.local[0]
const browser = await chromium.launch({...(process.env.CHROME ? {executablePath: process.env.CHROME} : {channel: 'chrome'}), args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']})
const bad = []
async function open(phone) {
  const page = await (await browser.newContext({viewport: {width: 844, height: 390}, isMobile: phone, hasTouch: phone})).newPage()
  page.on('pageerror', e => bad.push(e.message)); page.on('console', m => { if (m.type() === 'error') bad.push(m.text() + ' ' + m.location().url) })
  await page.addInitScript(() => {
    window.draws = 0; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => { window.draws++ }
  })
  return page
}
const at = (page, screen) => page.waitForFunction(s => document.body.dataset.screen === s, screen, {timeout: 120000, polling: 100})
const drawn = async page => { const n = await page.evaluate(() => window.draws); await page.waitForFunction(n => window.draws > n + 1000, n, {timeout: 30000, polling: 100}) }
const expected = what => { for (let i = bad.length; i--;) if (what.test(bad[i])) bad.splice(i, 1) } // errors a check caused itself
const step = name => console.log('ok  ' + name)
try {
  const page = await open(); let cut = 0, arrive; const held = new Promise(r => { arrive = r })
  await page.route('**/data/pictures-3.*', async r => { await held; await r.continue() })
  // The sky is refused once on the way, as a bad connection would.
  await page.route('**/data/sky.webp', r => cut++ ? r.continue() : r.abort())
  await page.goto(url, {waitUntil: 'commit'}); await at(page, 'menu'); assert.equal(cut, 2); step('loads, and asks again for a file that failed')
  expected(/ERR_FAILED.*\/data\/sky\.webp$/)
  await drawn(page); step('draws the menu')
  await page.keyboard.press('Enter'); await at(page, 'play'); await page.keyboard.down('KeyW'); await drawn(page); await page.keyboard.up('KeyW'); step('starts a round and walks')
  await page.waitForFunction(() => document.pointerLockElement, null, {timeout: 10000}); await page.evaluate(() => document.exitPointerLock()); await at(page, 'pause'); await page.keyboard.press('Enter'); await at(page, 'play'); step('catches the mouse, and holds still when it gets away')
  await page.keyboard.down('Space'); await page.waitForFunction(() => document.querySelector('#lab').classList.contains('on') && /^\d+\.\d cm$/.test(document.querySelector('#gap').textContent) && document.querySelector('#reticle').style.getPropertyValue('--o') === '1' && document.querySelector('#prey').style.getPropertyValue('--o') === '1', null, {timeout: 30000}); step('shows the leap while it takes aim')
  await page.keyboard.up('Space'); await page.waitForFunction(() => document.querySelector('#labTitle').textContent === 'Landed', null, {timeout: 30000, polling: 30}); step('leaps and lands')
  await page.keyboard.down('Space'); await page.waitForFunction(() => document.querySelector('#leap.down'), null, {timeout: 10000})
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', {value: true, configurable: true}); document.dispatchEvent(new Event('visibilitychange')) }); await at(page, 'pause'); await page.waitForFunction(() => !document.querySelector('#leap.down'), null, {timeout: 5000}); await page.keyboard.up('Space'); step('holds still out of sight, and lets go')
  // Twice, the second one before the pictures are back from the first. The larger pictures arrive right in the middle of it.
  await page.exposeFunction('arrive', () => arrive())
  await page.evaluate(async () => {
    const canvas = document.querySelector('#world'), x = canvas.getContext('webgl2').getExtension('WEBGL_lose_context'), on = name => new Promise(r => canvas.addEventListener(name, r, {once: true}))
    for (let i = 0; i < 2; i++) { const gone = on('webglcontextlost'), back = on('webglcontextrestored'); x.loseContext(); await gone; setTimeout(() => x.restoreContext(), 100); await back; if (i) window.arrive(); await new Promise(r => setTimeout(r, 200)) }
  })
  await drawn(page); step('draws again after a graphics reset')
  await page.close()
  // The kitchen is missing the first time.
  const unlucky = await open(); let missing = 1; await unlucky.route('**/data/kitchen.1.glb', r => missing-- > 0 ? r.fulfill({status: 404}) : r.continue())
  await unlucky.goto(url, {waitUntil: 'commit'}); await unlucky.waitForFunction(() => document.querySelector('#label').textContent === 'Try again' && !document.querySelector('#play').disabled, null, {timeout: 60000})
  expected(/404.*\/data\/kitchen\.1\.glb/)
  await unlucky.click('#play'); await at(unlucky, 'menu'); step('tries again when the kitchen did not arrive'); await unlucky.close()
  const pocket = await open(true), asked = []; pocket.on('request', r => asked.push(new URL(r.url()).pathname))
  // Its graphics are reset once on the way, with most of the pictures sent. None may be sent empty after that.
  await pocket.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype, send = proto.compressedTexSubImage2D; window.sent = 0; window.resets = 0
    proto.compressedTexSubImage2D = function (...a) {
      send.apply(this, a); if (++window.sent !== 500) return
      const x = this.getExtension('WEBGL_lose_context'); this.canvas.addEventListener('webglcontextlost', () => setTimeout(() => x.restoreContext(), 100), {once: true}); this.canvas.addEventListener('webglcontextrestored', () => { window.resets++ }); x.loseContext()
    }
  })
  await pocket.goto(url, {waitUntil: 'commit'}); await at(pocket, 'menu'); await pocket.tap('#play'); await at(pocket, 'play'); await drawn(pocket)
  assert.ok(asked.includes('/data/pictures-1.0.bin') && asked.includes('/data/phone/light.webp') && !asked.some(p => /pictures-3|^\/data\/(light|sky)/.test(p))); assert.equal(await pocket.evaluate(() => window.resets), 1); step('a phone plays, with the phone files alone, after a graphics reset while loading')
  // Everything a round can show at once, with the longest texts, on phones held both ways. The arcade adds its own class.
  await pocket.addStyleTag({content: '*{transition:none!important;animation:none!important}'})
  // A full table of six, as the list shows it in a shared room.
  await pocket.evaluate(() => {
    const list = document.createElement('ul'); list.id = 'rivals'; list.className = 'playing'; document.body.append(list)
    list.innerHTML = ['You', 'Maximiliana the Great', 'Guest-17D1', 'Guest-B48A', 'Guest-6DE1', 'Guest-A0C2'].map((name, i) => `<li style="--c:#7ab8ff"><i></i><span>${name}</span><b>${(12840 - i * 610).toLocaleString('en')}</b></li>`).join('')
  })
  for (const [width, height] of [[390, 800], [375, 553], [320, 568], [844, 390], [820, 280], [734, 283], [667, 331], [568, 320], [366, 229]]) {
    await pocket.setViewportSize({width, height})
    assert.deepEqual(await pocket.evaluate(notes => {
      const $ = s => document.querySelector(s), hits = new Set(), upright = innerWidth < innerHeight
      const put = o => { for (const k in o) { $(k).textContent = o[k] } }
      put({'#points': '1840', '#combo': 'x4', '#labTitle': 'Slowed 10 times', '#gap': '12.3 cm', '#speed': '0.88 m/s', '#angle': '42°', '#air': '120 ms', '#toast': 'Saved by the dragline'})
      for (const k of ['#combo', '#lab', '#toast']) $(k).classList.add('on'); $('#toast').classList.add('low')
      const look = (card, hint) => {
        $('#card').classList.toggle('on', card); $('#hint').classList.toggle('on', hint)
        const seen = ['#card', '#hint', '#lab', '#toast', '#eyes', '#leap', '#stick', '#clock', '#score', '#corner', '#rivals'].filter(k => getComputedStyle($(k)).display !== 'none' && getComputedStyle($(k)).opacity !== '0').map(k => [k, $(k).getBoundingClientRect()])
        if (!card && !seen.some(([k]) => k === '#rivals')) hits.add('#rivals is missing')
        seen.forEach(([k, a], i) => { if (a.left < -1 || a.right > innerWidth + 1 || a.top < -1 || a.bottom > innerHeight + 1) hits.add(k + ' leaves the screen'); for (const [l, b] of seen.slice(i + 1)) if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) hits.add(k + ' on ' + l) })
      }
      for (const arcade of [false, true]) {
        document.body.classList.toggle('arcade', arcade)
        for (const n of notes) { put({'#cardFigure': n.figure, '#cardTitle': n.title, '#cardText': n.text, '#hint': 'Left thumb crawls, right thumb looks'}); look(true, !upright) } // upright, a note waits until the hint is gone
        for (const text of ['Close enough. Hold Pounce to crouch', 'Got it! More, before the alarm rings']) { put({'#hint': text}); look(false, true) }
      }
      return [...hits]
    }, NOTES.map(({figure, title, text}) => ({figure, title, text}))), [], width + ' by ' + height)
  }
  // The menu, a round's end, the pause and the notebook, the same way. Text counts as wide as its words.
  for (const [width, height] of [[390, 800], [375, 553], [320, 568], [844, 390], [734, 283], [667, 331], [568, 320], [366, 229], [340, 213]]) {
    await pocket.setViewportSize({width, height})
    assert.deepEqual(await pocket.evaluate(notes => {
      const $ = s => document.querySelector(s), hits = new Set(), put = o => { for (const k in o) $(k).textContent = o[k] }
      const box = e => { const r = e.getBoundingClientRect(), words = document.createRange(); words.selectNodeContents(e); const w = e.matches('button,a,#marks,#corner,#rivals') ? r : words.getBoundingClientRect(); return {left: w.left, right: w.right, top: r.top, bottom: r.bottom} }
      const look = (name, parts) => {
        const seen = parts.map(k => [k, $(k)]).filter(([, e]) => e.getBoundingClientRect().height > 1 && getComputedStyle(e).opacity !== '0').map(([k, e]) => [k, box(e)])
        seen.forEach(([k, a], i) => { if (a.left < -1 || a.right > innerWidth + 1 || a.top < -1 || a.bottom > innerHeight + 1) hits.add(name + ': ' + k + ' leaves the screen'); for (const [l, b] of seen.slice(i + 1)) if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) hits.add(name + ': ' + k + ' on ' + l) })
      }
      const menu = (screen, a, b, story, label, results = []) => {
        document.body.dataset.screen = screen; $('#rivals').className = ''; $('#menu').classList.toggle('round', screen !== 'menu'); $('#again').hidden = screen !== 'pause'
        put({'#titleA': a, '#titleB': b, '#story': story, '#label': label, '#have': '24/24'}); $('#results').classList.toggle('show', results.length > 0)
        $('#results').innerHTML = results.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
        look(screen, ['#menu h1', '#story', '#results', '#play', '#again', '#open', '#keys', '#maker', '#corner', '#rivals'])
      }
      const round = [['Score', '12,840'], ['Best', '13,260'], ['Flies', 24], ['New facts', 12], ['Longest', '31.4 cm']]
      menu('menu', 'Spider', 'Simulator', 'Eight legs. One breakfast.\nCatch flies before the alarm rings.', 'Start hunting')
      menu('over', 'Swatted', 'flat', 'Its blood pressure is gone, so its legs curl in. Jump clear when the red mark appears.', 'Go again', round)
      menu('pause', 'Holding', 'still', 'Spiders are very good at this.', 'Keep going')
      document.body.dataset.screen = 'notes'
      for (const n of notes) for (const open of [true, false]) {
        $('#notes').classList.toggle('locked', !open); put({'#page': 'Field note 24 of 24', '#figure': open ? n.figure : '', '#fact': open ? n.title : 'Still to find', '#words': open ? n.page : n.how, '#source': open ? n.source : ''})
        look('note ' + n.id, ['#page', '#figure', '#fact', '#words', '#source', '#prev', '#marks', '#next', '#back', '#corner'])
      }
      document.body.dataset.screen = 'play'; $('#rivals').className = 'playing'
      return [...hits]
    }, NOTES.map(n => ({...n, page: told(n)}))), [], width + ' by ' + height)
  }
  // Alone in a room there is no list, not even an empty box.
  assert.deepEqual(await pocket.evaluate(() => {
    const list = document.querySelector('#rivals'); list.replaceChildren()
    return [['play', 'playing'], ['menu', ''], ['over', '']].map(([screen, name]) => { document.body.dataset.screen = screen; list.className = name; return getComputedStyle(list).display })
  }), ['none', 'none', 'none'])
  step('nothing covers anything on a phone, upright or on its side')
  assert.deepEqual(bad, []); step('no errors')
} catch (e) { console.error(e, '\nErrors on the page:', bad); process.exitCode = 1 } finally { await browser.close(); await new Promise(r => server.httpServer.close(r)) }
