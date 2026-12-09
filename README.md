# 随机学号抽取器

课堂随机点名工具：设定学号区间与排除名单，单个或批量抽取，每个学号中抽概率完全相等（crypto 随机数 + Fisher–Yates 洗牌，批量从同一池中不重复取）。

## 文件

| 文件 | 作用 |
| --- | --- |
| `index.html` | 页面结构、SVG 图标库与滤镜 |
| `style.css` | 五层液态玻璃、光晕背景、响应式样式 |
| `app.js` | 抽取逻辑、结果自适应布局、历史与持久化 |

无构建步骤、无后端、无接口依赖。字体从 jsDelivr 加载 Inter，加载失败自动回落系统字体。

## 功能

- 起始/终止学号、排除名单（支持 `7, 15-18` 区间写法）
- 单个或批量抽取，批量结果互不重复
- 结果卡片按人数与屏幕尺寸自动选择列数、卡高与字号
- 已抽走名单：可单个放回、全部放回、撤销上一轮
- 历史记录：展开看完整名单、单条复制、导出 CSV；只保留最近 12 小时，最多 30 条
- 设置与状态存 localStorage，刷新不丢
- 快捷键：输入框回车抽取，空白处空格抽取，Esc 关闭弹层

## Cloudflare Pages 部署

1. Cloudflare 控制台 → Workers & Pages → Create → Pages → Connect to Git
2. 选择仓库 `random-id-picker`，分支 `main`
3. Framework preset 选 `None`；**Build command 留空**；**Build output directory 填 `/`**
4. Save and Deploy

之后每次 push 到 `main` 都会自动重新部署；本地双击 `index.html` 也能直接用。

## 算法

候选池 = 区间内学号 − 排除集合 − 已抽走集合；用 `crypto.getRandomValues` 生成无偏随机整数（拒绝采样消除模偏差），对候选池做 Fisher–Yates 洗牌后取前 n 个，因此每个人的中抽概率均为 1/候选池大小。
