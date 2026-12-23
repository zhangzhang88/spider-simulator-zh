# AGENTS.md — 跳蛛模拟器（中文版）

给接手 Agent 的说明。用户 hao 看不懂英文，界面与说明必须全中文。

## 这是什么
原项目 [marginsystems/spider-simulator](https://github.com/marginsystems/spider-simulator)（MIT，Three.js 跳蛛抓苍蝇游戏）的简体中文版。只改文案，未改玩法逻辑。中文化范围：`index.html`、`src/main.js`、`src/notes.js`（24 条蜘蛛小知识）、`src/hud.js`、`src/wait.js`、`src/net/join.js`、`src/net/wire.js`、`src/style.css`（中文字体回退）。

## 结构
- `index.html` 入口；`src/*.js` 游戏源码；`src/style.css` 样式
- `public/` 场景数据与贴图（二进制，约 57 MB，**不进仓库**，见下）
- `vite.config.js` 构建配置（base=./，产物 `dist/`）
- `test/` 原项目测试；`tools/`、`blender/`、`assets-src/` 资产制作工具与来源清单

## 二进制资产（重要）
推送通道只能推文本，所以 `public/data/*`、`public/basis/*`、`cover.jpg`、`docs/*.gif|jpg` 不在仓库里。构建前跑：

```
node scripts/prepare-assets.mjs
```

它从原仓库固定 commit `b1ff27289d105d74ca440840da810ec1599fbef5` 的 raw 地址下载 14 个文件并按字节数校验，幂等（已有且大小对则跳过）。`public/credits.txt` 与 `public/data/level.json` 是文本，已在仓库内，脚本不会覆盖它们。Netlify 构建命令已包含这一步（见 `netlify.toml`）。

## 本地运行
```
node scripts/prepare-assets.mjs
npm ci
npm run build        # 产物 dist/，用任意静态服务器托管
# 或开发模式：npm run dev（5199 端口）
```
手机可玩（触屏摇杆+「扑」按钮），手机走轻量贴图。

## 已知坑
- 改中文文案后注意标题两行排版与按钮宽度，云端无头浏览器不可用，需真浏览器看一眼。
- `test/` 里可能有断言英文文案的用例，中文化后跑测试失败不代表游戏坏了，先看断言内容。
- 资产脚本里的字节数与固定 commit 绑定；换 commit 必须同步更新大小表。
- 不要把 `dist/`、`node_modules/`、二进制资产推回仓库（.gitignore 已覆盖）。
