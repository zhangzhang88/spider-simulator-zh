// What a phone or tablet gets. A browser there closes the page when it takes too much memory, and the full
// kitchen takes over a gigabyte. So it gets the same kitchen with smaller pictures, cut by tools/split.mjs.
// Pictures come in steps, each with the next larger sizes: `first` opens the curtains, `later` follows while the game runs.
// A computer always gets the full game. `?phone=1` shows the phone's version there, `?phone=0` the full one.
export const isPhone = (search, coarse) => { const asked = new URLSearchParams(search).get('phone'); return asked === null ? coarse : asked !== '0' }
export const LOOKS = {
  full: {from: '', first: [1, 2], later: [3], dpr: 1.75, samples: 4, sun: 4096, close: 2048, film: 512},
  phone: {from: 'phone/', first: [1], later: [2], dpr: 1.5, samples: 2, sun: 2048, close: 1024, film: 256}
}
export const PHONE = typeof window !== 'undefined' && isPhone(location.search, matchMedia('(pointer:coarse)').matches)
export const LOOK = LOOKS[PHONE ? 'phone' : 'full']
// The files of the kitchen, the shapes first: there is much to get ready with them while the pictures are on their way.
const steps = list => list.map(n => `pictures-${n}.bin`)
export const files = look => ['kitchen.glb', ...steps(look.first), look.from + 'light.webp', look.from + 'sky.webp', 'probes.bin']
export const more = look => steps(look.later)
// These come in pieces of 2 MB, see fetch.js.
export const PARTS = /^(kitchen|pictures-\d)\./
