// The line under the title while the kitchen loads, and the buttons that spring up where it was.
import {MathUtils} from 'three'
import {$, swap} from './hud.js'

export function createWait() {
  let shown = 0, number = -1, words = ''
  const button = () => { $('#go').classList.add('ready'); $('#play').disabled = false }
  return {
    failed: false,
    late: false, // the connection has gone quiet
    bytes: 0, // how much has come down, up to 1
    jobs: {read: 0, shaders: 0, tried: 0, sent: 0}, // what is done with it meanwhile, each up to 1
    get built() { const {read, shaders, tried, sent} = this.jobs; return .1 * read + .25 * shaders + .4 * tried + .25 * sent },
    get all() { return .6 * this.bytes + .4 * this.built },
    // The line runs after the real number and never goes back. Between two steps it creeps on a little, so it never looks stuck.
    step(real) {
      const goal = this.late ? this.all : Math.min(1, Math.max(this.all, Math.min(this.all + .05, shown + .012 * real)))
      shown = Math.max(shown, MathUtils.damp(shown, goal, goal > this.all ? 60 : 5, real)); const n = Math.min(99, Math.round(shown * 100))
      $('#thread').style.transform = `scaleX(${shown.toFixed(4)})`; $('#bead').style.transform = `translateX(${(shown * $('#wait').offsetWidth).toFixed(1)}px)`
      if (number !== n) { number = n; $('#percent').textContent = n + '%'; $('#wait').setAttribute('aria-valuenow', n) }
      const say = this.late ? '网络有点慢，还在努力加载' : this.bytes < .999 ? '正在摆桌子' : '正在拉开窗帘'; if (say !== words) swap($('#stage'), words = say)
    },
    done() { button(); $('#open').disabled = false; setTimeout(() => $('#go').classList.add('up'), 700) },
    // From here the button loads the page again.
    fail() { this.failed = true; button() }
  }
}
