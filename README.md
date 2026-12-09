# 随机学号抽取器

单文件 HTML 的课堂随机点名工具：设定学号区间与排除名单，单个或批量抽取，等概率（crypto 随机数 + Fisher–Yates）。

## 功能

- 起始/终止学号、排除名单（支持 `7, 15-18` 区间写法）
- 单个或批量抽取，批量结果互不重复
- 结果卡片按人数与屏幕尺寸自适应
- 已抽走名单：可单个放回、全部放回、撤销上一轮
- 历史记录：展开看完整名单、单条复制、导出 CSV，只保留最近 12 小时、最多 30 条
- 设置与状态存 localStorage，刷新不丢

## Cloudflare Pages 部署

1. Cloudflare 控制台 → Workers & Pages → Create → Pages → Connect to Git
2. 选择本仓库，分支 `main`
3. Framework preset 选 `None`，**Build command 留空**，**Build output directory 填 `/`**
4. Save and Deploy

页面没有任何构建步骤，`index.html` 即产物，全部样式与脚本内联，无后端依赖。字体从 jsDelivr 加载 Inter，加载失败会自动回落到系统字体。
