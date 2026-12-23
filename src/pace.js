// How sharp the picture can be. It gives up sharpness only when that makes the game run better, and it
// takes it back when things are calm: some screens are held at 30 frames a second by the phone, and one
// slow moment says nothing about the next.
export const LEAST = .5
const STEP = .1, SLOW = 21, SETTLE = 12, LOOK = 45, CALM = 600, REST = 3600 // ms; frames
export function createPace() {
  let quality = 1, slow = 0, calm = 0, wait = 0, sum = 0, rest = 0, patience = CALM, usual = 16.7, from = 0, base = 0, rising = false
  const set = q => { quality = Math.round(Math.min(1, Math.max(LEAST, q)) * 10) / 10; wait = SETTLE + LOOK; sum = 0; slow = calm = 0 }
  // Takes the length of one frame, gives back how sharp to draw, .5 to 1.
  return ms => {
    if (wait > 0) { // just changed: the first frames do not count, then it looks whether it helped
      if (wait-- <= LOOK) sum += ms; if (wait) return quality
      const now = sum / LOOK; usual = now
      if (rising) { rising = false; if (now > SLOW) { patience = Math.min(REST * 4, patience * 2); base = 0; set(quality - STEP) } }
      else if (base && now < base * .93) { base = now; from = quality } // it helped
      else if (base && from - quality > STEP * 2.5) { quality = from; base = 0; rest = REST } // half the picture gone and no faster: it is something else
      return quality
    }
    usual += (ms - usual) * .05; slow = ms > SLOW ? slow + 1 : Math.max(0, slow - 1); calm = slow ? 0 : calm + 1; if (rest) rest--
    if (slow > 45 && !rest && quality > LEAST) { if (!base) { base = usual; from = quality } set(quality - STEP) }
    else if (calm > patience && quality < 1) { base = 0; rising = true; set(quality + STEP) }
    else if (calm > 120) base = 0
    return quality
  }
}
