# 随机学号抽取器 · React + 液态玻璃版

课堂随机点名工具。功能、文案、主题与交互沿用原版单文件应用，界面全部换成液态玻璃（liquid glass）组件；
逻辑从原版 `app.js` 逐段移植为 TypeScript，改用 React 状态驱动。

## 运行

```bash
npm install
npm run dev        # 开发预览
npm run typecheck  # tsc --noEmit（strict，TS7 原生编译器）
npm run lint       # ESLint（flat config，忽略 vendored 的 liquid-glass）
npm run build      # 产物在 dist/index.html（单文件，可直接双击打开或上传静态托管）
```

Node 18+ 即可。构建用了 `vite-plugin-singlefile`，所有 JS/CSS/字体内联进一个 HTML，
连手写识别引擎（约 519KB）也一起内联，所以 `dist/index.html` 单独拷走就能用，不依赖任何外链。

CI（GitHub Pages 部署 workflow）在 build 前会先跑 `typecheck` 与 `lint`，类型错误不再静默上线。

工具链说明：`typescript` 依赖别名到 `@typescript/typescript6`（TS6，提供 `tsc6` 与 ESLint 所需的编译器 API），
`@typescript/native` 别名到 typescript@7 提供原生 `tsc`。typecheck 门禁走 `tsc6`：
TS7 原生二进制在当前兼容包布局下解析不到内置 lib 声明（上游打包问题），`tsc6` 稳定且检查等价。
两个 TS 别名依赖均精确固定版本（不带 caret）：上游发新版时 `npm ci` 会对别名范围重新求值，
导致与 lockfile 失同步而直接失败；升级时请同步更新 package.json 与 package-lock.json。

## 目录

```
src/
  App.tsx                 组合根：全局状态、副作用、事件处理与各面板装配
  main.tsx                入口，按顺序引入样式、挂载手写桥、注册 Service Worker
  boot.ts                 启动加载动画控制（注入 / 最短展示 / 淡出移除 / 兜底超时）
  boot-asset.ts           splash 样式与 markup（由 scripts/sync-boot.mjs 生成，勿手改）
  overlay.css             玻璃控件微调、投影模式样式
  components/
    app/                  自有 UI 拆分
      shared.ts           共享常量与工具（主题项、玻璃参数、设备分级）
      ui.tsx              Icon / MiniBtn 小组件
      useDraw.ts          抽取动画 hook（rAF 滚动数字 → finish 提交）
      useScreenLayout.ts  结果区自适应布局（含 resize 重排）
      ResultScreen.tsx    结果区纯渲染（滚动/占位/累计/大字/芯片）
      SettingsPanel.tsx   设置卡片
      StagePanel.tsx      舞台卡片（结果 + 操作）
      HistoryList.tsx     历史记录列表
      RemovedModal.tsx    已抽走学号弹窗
      PresentOverlay.tsx  全屏投影模式
    ScratchZone.tsx       手写识别区（左半=排除，右半=指定下一次），自建 pad 与落笔采样
    Sprite.tsx            SVG 图标 symbol 注入
    liquid-glass/         官方液态玻璃组件（MIT，未改动）
  legacy/
    logic.ts              原版数据层：存储、区间解析、候选池、历史、CSV 等
    galaxy.ts             抽取时的银河粒子（canvas）
    handwriting.ts        @edumedia/handwriting-number-recognition 桥接
    css/                  原版 style.css / sets.css / themes.css / custom.css 原样保留
```

## 启动加载动画

打开页面先显示一块液态玻璃 splash（渐变转环 + logo + 流光进度条），随主题明暗自动换色，
React 挂载完成后淡出移除；`prefers-reduced-motion` 时全部动画静止。

- GitHub Pages / 单文件版：splash 静态写在 `index.html`（`boot:start/end` 标记 + `<style id="boot-css">`），首帧即渲染；
- Tiana 入口（`assets/app.js`）：宿主页面没有我们的 index.html，`src/boot.ts` 在模块求值时注入同一份 splash；
- 修改 splash 外观只改 `index.html`，然后运行 `node scripts/sync-boot.mjs` 重新生成 `src/boot-asset.ts`；
- 脚本加载失败时 15 秒兜底自动收起，不会卡死在加载态。

## 全屏投影模式

教室大屏场景：按 `F` 或点结果卡片右上角「投影」进入全屏，隐藏全部设置与控件，
只保留抽取结果和一个大按钮「下一轮」（空格同样触发下一轮）。
按 `Esc` 或点「退出投影」返回。投影中结果字号按屏幕自动放大，主题与背景动效保持不变。

## 关键行为（与原版一致）

- 存储键：`rollcall.v2`（数据）、`rollcall.temp.v1`（临时集标记）、`rollcall.v1`（旧版迁移）、`rollcall.theme`（主题）
- 记录保留 7 天，每分钟巡检过期；历史最多 60 条，撤销/重做各 30 步
- 抽取使用 `crypto.getRandomValues` + 拒绝采样 + Fisher–Yates，概率完全均等
- 抽取动画 3400ms（`prefers-reduced-motion` 时 900ms），刷新间隔 `34 + 300·p⁴`
- 四套主题：深空、暮霞、晨光、薄荷；`deep/dusk` 为深色底，`dawn/mint` 为浅色底
- 首次打开默认「晨光」（浅色），之后记住用户选择
- 支持安装为桌面应用：`public/manifest.webmanifest` + `public/sw.js`（离线缓存入口页与图标），图标在 `public/` 下（SVG + 180/192/512 + maskable）
- CSV 导出表头 `日期,时间,轮次,人数,当时候选池,学号`，带 BOM + CRLF

## 手写识别区

“开始抽取”按钮下方有一块几乎全透明的画布（左右各半，这是原版设计）：
左半写数字 = 从候选池悄悄排除，右半写数字 = 指定抽中该号。
停笔约 0.78 秒后自动识别；写错范围、识别失败都按原版静默忽略。

多次书写会累积生效（不再是后写覆盖前写）：

- 排除项全部保留，跨多次抽取持续生效；同一个号重复写只算一次；
- 指定项按写入先后排队占位；抽取人数少于写入个数时，只取最早写的几个，剩下的留到下一轮；
- 同一个号既排除又指定时以排除为准（它不在候选池里）；
- 队列最多保留 40 条。

## 说明

- `src/components/liquid-glass/` 为官方组件源码（MIT，https://github.com/bilalgursen/liquid-glass ），原样拷贝，未做修改。
- 玻璃面板背后的彩色柔光在 `src/overlay.css`（`.card-glow`）里，深色主题下没有它玻璃会发黑。
