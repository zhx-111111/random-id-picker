# 随机学号抽取器 — LinkRaft 项目源码导出

- 导出时间：2026-12-12
- 来源平台：NamesLink / LinkRaft AI Website Builder
- bizId：`WSG20261212144446000001`
- conversationId：`DD6410C47EBF5F220CB5641A2B50E6EE`
- 项目说明：课堂随机学号抽取工具，支持多套抽取集、起止学号、排除名单、单个/批量抽取、抽中后移出候选池；记录仅保存在当前浏览器。

## 目录结构

- `src/` — 应用源码（页面、组件、数据、hooks、样式、路由等）
- `public/` — 静态资源（原始脚本/样式、favicon、robots、sitemap 等）
- `.wxz/` — 平台生成的工作区清单、manifest、蓝图与构建就绪标记
- `.zero/component-library/` — 平台组件库副本
- 根目录配置：`package.json`、`pnpm-lock.yaml`、`vite.config.ts`、`tsconfig.json`、`tailwind.config.js`、`postcss.config.js`、`biome.json`、`components.json`、`prd.md`、`design.md`、`index.html` 等

## 本地运行

```bash
pnpm install
pnpm dev        # 本地开发
pnpm build      # 生产构建
pnpm type-check # 类型检查
pnpm lint       # Biome 检查
```

## 导出说明与已知限制

1. 平台页面上的「Download source（下载源码）」按钮在当前账号/方案下为禁用（unavailable）状态；本包是通过登录后的工作区文件读取接口，按文件清单逐文件导出汇总而成。
2. 清单共 114 项，其中 **113 项已成功保存**；文件 `core` 后端持续返回 `ServiceUnavailable: 远程调用失败`，无法读取，已在包内保留缺失记录。
3. `public/favicon.ico` 为从预览沙箱获取的原始二进制文件（工作区读取接口会对二进制做转码，直接读取会损坏图标）。
4. 以下空文件是正常的占位/就绪标记，不是导出失败：
   - `.wxz/.nm-ready`
   - `.wxz/site-ready`
   - `src/assets/.gitkeep`
5. `.env` 中的 Supabase 配置均为注释占位，不含真实密钥。
