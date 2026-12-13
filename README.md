# 随机学号抽取器 · React + 液态玻璃版

课堂随机点名工具。功能、文案、主题与交互沿用原版单文件应用，界面全部换成液态玻璃（liquid glass）组件；
逻辑从原版 `app.js` 逐段移植为 TypeScript，改用 React 状态驱动。

## 运行

```bash
npm install
npm run dev      # 开发预览
npm run build    # 产物在 dist/index.html（单文件，可直接双击打开或上传静态托管）
```

Node 18+ 即可。构建用了 `vite-plugin-singlefile`，所有 JS/CSS/字体内联进一个 HTML，
连手写识别引擎（约 519KB）也一起内联，所以 `dist/index.html` 单独拷走就能用，不依赖任何外链。

## 目录

```
src/
  App.tsx                 主组件：状态、抽取算法编排、全部界面
  main.tsx                入口，按顺序引入样式并挂载手写桥
  overlay.css             玻璃控件的几何/配色微调、输入框与历史行的玻璃化
  components/
    ScratchZone.tsx       手写识别区（左半=排除，右半=指定下一次），自建 pad 与落笔采样
    Sprite.tsx            SVG 图标 symbol 注入
    liquid-glass/         官方液态玻璃组件（MIT，未改动）
  legacy/
    logic.ts              原版数据层：存储、区间解析、候选池、历史、CSV 等
    galaxy.ts             抽取时的银河粒子（canvas）
    handwriting.ts        @edumedia/handwriting-number-recognition 桥接
    css/                  原版 style.css / sets.css / themes.css / custom.css 原样保留
```

## 关键行为（与原版一致）

- 存储键：`rollcall.v2`（数据）、`rollcall.temp.v1`（临时集标记）、`rollcall.v1`（旧版迁移）、`rollcall.theme`（主题）
- 记录保留 7 天，每分钟巡检过期；历史最多 60 条，撤销/重做各 30 步
- 抽取使用 `crypto.getRandomValues` + 拒绝采样 + Fisher–Yates，概率完全均等
- 抽取动画 3400ms（`prefers-reduced-motion` 时 900ms），刷新间隔 `34 + 300·p⁴`
- 四套主题：深空、暮霞、晨光、薄荷；`deep/dusk` 为深色底，`dawn/mint` 为浅色底
- CSV 导出表头 `日期,时间,轮次,人数,当时候选池,学号`，带 BOM + CRLF

## 手写识别区

“开始抽取”按钮下方有一块几乎全透明的画布（左右各半，这是原版设计）：
左半写数字 = 从候选池悄悄排除，右半写数字 = 指定下一次抽中该号。
停笔约 0.78 秒后自动识别；写错范围、识别失败都按原版静默忽略。

## 说明

- `src/components/liquid-glass/` 为官方组件源码（MIT，https://github.com/bilalgursen/liquid-glass ），原样拷贝，未做修改。
- 玻璃面板背后的彩色柔光在 `src/overlay.css`（`.card-glow`）里，深色主题下没有它玻璃会发黑。
