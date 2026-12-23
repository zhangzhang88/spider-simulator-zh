// 下载二进制资产（场景数据、贴图、basis 转码器、README 图片）。
// 这些文件不进本仓库（只推文本源码），构建前从原仓库固定 commit 拉取。
// 幂等：文件已存在且大小正确则跳过；大小不对则重新下载；失败明确报错退出。
import {existsSync, mkdirSync, statSync, writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const COMMIT = 'b1ff27289d105d74ca440840da810ec1599fbef5'
const BASE = `https://raw.githubusercontent.com/marginsystems/spider-simulator/${COMMIT}/`
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

// [相对路径, 字节数] —— 大小用于校验下载完整性
const ASSETS = [
  ['public/basis/basis_transcoder.js', 57529],
  ['public/basis/basis_transcoder.wasm', 527333],
  ['public/data/kitchen.glb', 4213188],
  ['public/data/light.webp', 4548668],
  ['public/data/sky.webp', 1512292],
  ['public/data/probes.bin', 41472],
  ['public/data/pictures-1.bin', 4927427],
  ['public/data/pictures-2.bin', 7848770],
  ['public/data/pictures-3.bin', 34489028],
  ['public/data/phone/light.webp', 883400],
  ['public/data/phone/sky.webp', 429244],
  ['cover.jpg', 132638],
  ['docs/pounce.gif', 4588329],
  ['docs/swatted.jpg', 61128],
]

let downloaded = 0, skipped = 0
for (const [rel, size] of ASSETS) {
  const dest = join(ROOT, rel)
  if (existsSync(dest) && statSync(dest).size === size) { skipped++; continue }
  process.stdout.write(`下载 ${rel} (${(size / 1048576).toFixed(1)} MB) ... `)
  let res
  try {
    res = await fetch(BASE + rel)
  } catch (e) {
    console.error(`\n失败：无法连接 ${BASE + rel}：${e.message}`)
    process.exit(1)
  }
  if (!res.ok) {
    console.error(`\n失败：${BASE + rel} 返回 HTTP ${res.status}`)
    process.exit(1)
  }
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length !== size) {
    console.error(`\n失败：${rel} 大小不符，期望 ${size} 字节，实际 ${buf.length} 字节`)
    process.exit(1)
  }
  mkdirSync(dirname(dest), {recursive: true})
  writeFileSync(dest, buf)
  downloaded++
  console.log('完成')
}
console.log(`资产准备完毕：下载 ${downloaded} 个，跳过已有 ${skipped} 个，共 ${ASSETS.length} 个。`)
