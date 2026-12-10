# 随机学号抽取器

课堂随机点名用的小工具。苹果风液态玻璃界面，纯静态，无构建、无依赖，双击 `index.html` 即可使用。

## 部署（Cloudflare Pages 直连）

1. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git，选中本仓库；
2. Framework preset：`None`
3. Build command：留空
4. Build output directory：`/`
5. Save and Deploy。

根目录本身就是完整站点，无需任何构建步骤。

## 文件结构

| 文件 | 作用 |
| --- | --- |
| `index.html` | 页面结构、SVG 图标符号、主题切换器、首帧防闪脚本 |
| `style.css` | 液态玻璃主样式、抽取态动画、结果卡自适应 |
| `sets.css` | 抽取集（多套名单）相关组件 |
| `themes.css` | 四套背景主题的色令牌与浅色重绘 |
| `app.js` | 抽取逻辑、持久化、银河粒子 |
| `theme.js` | 背景主题切换（改 `data-theme` / `data-tone` 并记忆） |

## 背景主题

右上角四个按钮切换，选择记在 `localStorage['rollcall.theme']`。

- **深空**（默认，`deep`）：近黑底 + 青紫粉四团光晕
- **晨光**（浅色，`dawn`）：冷蓝晨雾底
- **薄荷**（浅色，`mint`）：淡绿底
- **暮霞**（暖暗，`dusk`）：暖橘紫暗底

实现方式是 `html[data-theme]` 上覆盖一组 `--au1..--au4` 光晕色令牌，四套共用同一套玻璃结构，只换颜色；浅色主题额外走 `html[data-tone="light"]` 的一组重绘规则（墨色文字、白金版玻璃、输入框、按钮、历史与弹层）。首帧由 `index.html` 内联脚本先读存储再上色，避免刷新时闪白。

## 抽取规则

- 默认学号范围 1–52，可改起止值，可排除指定学号；
- 单抽或一次抽 N 个：对候选池做 Fisher–Yates 洗牌，随机源为 `crypto.getRandomValues`，批量抽取从同一池中不重复取出，各号概率均等；
- 多套抽取集，每套独立保存记录，保留 7 天；
- 记录与设置存在浏览器本地，不上传任何数据。
