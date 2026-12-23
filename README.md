# 跳蛛模拟器（中文版）

你是一只跳蛛，在一张巨大的早餐桌上抓苍蝇，赶在闹钟把「巨人」吵醒之前多抓几只。WASD 爬行，按住 Shift 潜行，按住空格蓄力、松开扑出；停太久小心苍蝇拍。手机触屏也能玩。

- **在线试玩**：https://statuesque-otter-7a8ece.netlify.app/
- **本地运行**：`node scripts/prepare-assets.mjs && npm ci && npm run build`，再用任意静态服务器托管 `dist/`；或 `npm run dev` 开发模式。
- 本仓库只含文本源码，二进制场景资产构建时由 `scripts/prepare-assets.mjs` 从原仓库下载（见 AGENTS.md）。

> 中文改版说明：本版本在原项目 [Spider Simulator](https://github.com/marginsystems/spider-simulator)（MIT 许可）基础上将界面文案改为简体中文，玩法与逻辑未改动。原作者与许可见下文及 LICENSE。

---

<p align="center"><a href="https://mergestorm.ai/?utm_source=spider-simulator&amp;utm_medium=readme&amp;utm_campaign=built-by"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/mergestorm-dark.svg"><img src="docs/mergestorm.svg" width="96" alt="Mergestorm logo"></picture></a></p>

<h1 align="center">Spider Simulator</h1>

<p align="center"><b>Built by <a href="https://mergestorm.ai/?utm_source=spider-simulator&amp;utm_medium=readme&amp;utm_campaign=built-by">Mergestorm</a></b>, the software factory for AI agents.</p>

<p align="center">
  <a href="https://openwebarcade.com/games/spider-simulator"><b>Play it on Open Web Arcade</b></a> &nbsp;·&nbsp;
  <a href="https://github.com/marginsystems/spider-simulator/releases/latest"><b>Download</b></a> &nbsp;·&nbsp;
  <a href="#the-real-spider"><b>The science</b></a>
</p>

<p align="center">
  <a href="https://github.com/marginsystems/spider-simulator/actions/workflows/build.yml"><img src="https://github.com/marginsystems/spider-simulator/actions/workflows/build.yml/badge.svg" alt="Build"></a>
  <a href="https://github.com/marginsystems/spider-simulator/releases/latest"><img src="https://img.shields.io/github/v/release/marginsystems/spider-simulator" alt="Release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT"></a>
</p>

Be a real jumping spider on a very large breakfast table.

Spider Simulator is an open-source, third-person browser game built with **Three.js** and WebGL 2. Its jumps, steps, silk and eyes follow published research. Catch flies before the alarm wakes the giants, and pick up 24 true facts along the way.

[Play it free on Open Web Arcade](https://openwebarcade.com/games/spider-simulator). It runs in your browser, there is nothing to install, and touch controls are included. The site also lists other [open-source Three.js games](https://openwebarcade.com/engine/three-js).

An AI agent built it with three of our free [Three.js skills](https://github.com/marginsystems/threejs-game-rendering): game rendering, Poly Haven sky and photogrammetry. Read the [guide](https://mergestorm.ai/threejs-skills) or [how the game was built](https://mergestorm.ai/blog/threejs-game-built-with-agent-skills).

<p align="center"><img src="docs/pounce.gif" alt="A furry jumping spider crouches, leaps in slow motion and catches a fly, while a panel shows its take-off speed and angle"></p>

## Download and play

1. Get [`spider-simulator.zip`](https://github.com/marginsystems/spider-simulator/releases/latest/download/spider-simulator.zip) from the latest release and unzip it.
2. In that folder, run `node play.mjs`. The game opens in your browser.

There is nothing to install or build. Without Node.js, `python3 -m http.server 5188` works too: open `http://localhost:5188`. It needs a browser with WebGL 2.

## How to hunt

Get within about 10 cm of a fly. Walk the last stretch slowly, because running scares it. Hold Space to crouch: dots show the path of the leap. Let go to pounce. Catches in quick succession build a combo, and each one wins back three seconds.

Stay in one place too long and a red mark appears. Jump clear before the swatter lands, or get under something: it stops at the highest thing below it.

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Crawl | WASD or arrow keys | Left stick |
| Stalk | Hold Shift | Tilt the stick gently |
| Look | Mouse | Drag |
| Pounce | Hold Space, let go | Hold Pounce, let go |
| See through its eyes | Hold E | Hold Eyes |
| Turn the spider around in the menu | Drag, scroll to come closer | Drag, pinch to come closer |
| Pause | Escape | Pause button |
| Sound | M | Speaker button |

The game starts muted.

## The real spider

The animal is modelled on *Phidippus*, the regal jumping spider and its relatives. A pounce is over in about a tenth of a second, so the game shows it 5 times slower, like the high-speed cameras used to study it.

**The launch.** To reach a fly at distance *x* and height *y*, there is a cheapest possible take-off speed:

$$v_{min} = \sqrt{g\left(y + \sqrt{x^2 + y^2}\right)}$$

The game's spider leaves 18% faster than that, up to 1 m/s, and takes the flatter of the two paths that hit. The path starts where the feet let go, about 5 mm into the push. After that, only gravity acts:

$$y = x\tan\theta - \frac{g x^2}{2 v^2 \cos^2\theta}$$

The 18% is our one fitted number. This is how it compares with filmed spiders:

| Level jump | In the game | Measured |
| --- | --- | --- |
| 3 cm, take-off speed | 0.56 m/s | 0.57 m/s [1] |
| 6 cm, take-off speed | 0.85 m/s | 0.83 m/s [1], 0.95 m/s [2] |
| 6 cm, take-off angle | 21.5° | 22° [1], 26.5° [2] |
| 6 cm, push | 23 ms at 3.8 g | 21 ms at 4.7 g [2] |

`npm test` holds the speeds inside the error bands published in [1], and the angle between the two papers' values, give or take 2°.

| What the spider does | Why |
| --- | --- |
| Pushes with the two back pairs of legs, front pair raised | Filmed take-offs of *P. regius* [2] |
| Tips backward in the air, belly to the target, then levels out | Backward pitch, then dragline braking [1] |
| Throws all eight legs forward before contact | The "catching basket" [1] |
| Trails a straight, tight thread that is glued down first. It brakes and steadies the spider but never pulls it along. After a fall it hangs on the thread, turns round and climbs back, front legs first | The same, though a real one hangs for 5 to 15 seconds [1] |
| Steps with four feet at a time | Left 1 and 3 with right 2 and 4 [3] |
| Sees one small sharp spot in a wide blur | Principal eyes cover 2 to 5 degrees, the other six watch for movement [4] |

**Simplified for play:** walking speed, how easily flies scare, and how long the crouch takes are tuned by feel. Whether the push comes mostly from muscle or from fluid pressure is still debated [2, 5].

1. Hill, D. E. (2006). [Targeted jumps by salticid spiders](https://www.peckhamia.com/epublications/Hill%202006%20Targeted%20jumps%20by%20salticid%20spiders%20V9%20EB%20PDF.pdf).
2. Nabawy, M. R. A. et al. (2018). [Energy and time optimal trajectories in exploratory jumps of the spider *Phidippus regius*](https://doi.org/10.1038/s41598-018-25227-9). *Scientific Reports* 8, 7142.
3. Foelix, R. F. (1996). *Biology of Spiders*.
4. [Jumping spider: Vision](https://en.wikipedia.org/wiki/Jumping_spider#Vision), Wikipedia, and Nagata, T. et al. (2012). [Depth perception from image defocus in a jumping spider](https://doi.org/10.1126/science.1211667). *Science* 335, 469-471.
5. Parry, D. A. and Brown, R. H. J. (1959). The jumping mechanism of salticid spiders. *Journal of Experimental Biology* 36, 654-664.
6. Yap, T. F. et al. (2022). [Necrobotics: Biotic materials as ready-to-use actuators](https://doi.org/10.1002/advs.202201174). *Advanced Science* 9, 2201174.

Some field notes show their fact while you read: legs that fold and fill again, back legs that snap straight, eye tubes that swing inside the head. Each one names its own source. They are all in [`src/notes.js`](src/notes.js).

<p align="center"><img src="docs/swatted.jpg" alt="A swatted spider on the table: the abdomen has sunk in and all eight legs have curled in under the body"></p>

## Build from source

Use Node.js 22.12 or newer. Baked light and packed assets are included, so Blender is only needed to change the scene.

```sh
git clone https://github.com/marginsystems/spider-simulator.git
cd spider-simulator
npm ci
npm run dev
```

Then open `http://localhost:5199`.

`npm test` checks the movement code, and runs a clash check on the spider: legs, feelers, jaws, eyes and head are measured against each other while it stands, waves, aims, walks and pounces. It also checks that legs come to rest and stay on their own side of a plate, a fruit and a basket, that it steps off a rim the right way up, and that the camera never swings on its own or loses sight of the spider. `npm run build` writes a static site to `dist/`. Serve it over HTTP.

## Inside the game

| What you see | How it works |
| --- | --- |
| Fur that catches the light | [Instanced strands](src/hair.js) in three coats with Kajiya-Kay highlights, grown over a [procedural body](src/spider.js). |
| Metallic green jaws | Many *Phidippus* have them. [Two ridged barrels](src/spider.js) under the eyes, with a dark fang folded across the end of each. |
| Flies worth hunting | A [green bottle fly](src/bottle.js) built in code: faceted eyes, veined wings, bristles, and front feet it stops to clean. |
| Feet that stay where they land | Three-segment leg IK with an alternating gait, planted on the real collision mesh. A foot only goes where the leg can reach, never through a plate, and a spider that stands still [does not move its feet](test/still.test.js). |
| Legs that never touch an eye | Hips under the edge of the head, knees carried outward, and a solver that swings a leg away from its neighbours and the eyes. [Checked in millimetres](test/anatomy.test.js). |
| Eyes that reflect the room | [Domed lenses in sockets](src/mirror.js). The reflection is filmed from the spider's own position, and its legs and feelers are traced into it live. |
| Crawling on any surface | [A small ball](src/player.js) held at ride height by the closest point of a bounding volume hierarchy. Where two surfaces meet, it looks for the next place with room for the whole body and climbs there in one move. At a rim it steps or hops down instead of walking on underneath, unless it is stalking. |
| A calm camera | [One spring with a speed limit](src/view.js). The mouse turns it one to one. It looks a moment ahead, slides round what comes between it and the spider, and only looks through what is thin. |
| A spider that is there first | [The spider is built in code](src/spider.js) in a moment, so it turns on [a dark floor](src/stage.js) while the kitchen downloads around it. |
| What a flyswatter leaves | [The soft abdomen sinks and keeps the print of the net, the hard head only tips over](src/crushed.js). Then all eight legs slowly curl in: muscles pull a spider's legs in, blood pressure pushes them out [5], and the pressure is gone [6]. How long that takes has not been published, so the speed is a guess. |
| Sunlight that bounces | [Cycles](blender/bake.py) bakes indirect light and six-way probes. The sun and its shadows stay live. |
| Detail at a spider's scale | [Shader relief](src/light.js) adds wood pores, crumb and glaze finer than the scanned textures hold. |
| Weight | The spider's body and feet, and the nearest flies, shade the baked light under them. |
| Fur and shadows that hold still | [Each frame is blended with the ones before it](src/steady.js). Points on the spider are followed as its legs and head move, so nothing smears. |
| Tiny scale | [Bokeh, sunbeams and bloom](src/lens.js). The lens holds the spider and its prey sharp together. |
| Sound | [Synthesised in the browser](src/audio.js). There are no audio files. |
| Phones | [The same kitchen with smaller pictures](src/phone.js), 19 MB instead of 58. They are [cut from the full textures](tools/split.mjs), not compressed again. A computer always gets the full version; `?phone=1` shows the other one there. |
| Loading | The [shapes come first](src/world.js), so everything can be made ready while the small pictures are on their way. A phone opens after 11 MB, a computer after 23. The [larger sizes](src/ktx.js) are added while the game runs. |

The scene can be rebuilt from its Poly Haven sources. Each `scan.json` in `assets-src/` lists the original file URLs. Download them beside it, run `tools/sky.py`, then `blender -b --factory-startup -P blender/bake.py -- 4096 224`, `node tools/pack.mjs` and `node tools/split.mjs`.

## Built by Mergestorm

<a href="https://mergestorm.ai/?utm_source=spider-simulator&amp;utm_medium=readme&amp;utm_campaign=built-by"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/mergestorm-dark.svg"><img src="docs/mergestorm.svg" width="72" align="left" alt="Mergestorm logo"></picture></a>

Spider Simulator is made and maintained by [Mergestorm](https://mergestorm.ai/?utm_source=spider-simulator&utm_medium=readme&utm_campaign=built-by), a cloud software factory for AI agents. Every change to this game goes through it: Mergestorm reviews each pull request and lands it on `main`.

<br clear="left">

## License

The code is [MIT](LICENSE). The Mergestorm name and logo are not covered by that license. The scanned props, textures and sky are CC0 from [Poly Haven](https://polyhaven.com). Fonts have their own terms. See the [credits](public/credits.txt).
