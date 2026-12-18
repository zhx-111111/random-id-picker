/* 从 index.html 提取启动 splash 的样式与markup，生成 src/boot-asset.ts。
   Tiana 入口（assets/app.js，宿主页面不含我们的 index.html）由 src/boot.ts
   在运行时注入同一份 splash，保证两处外观完全一致。
   用法：node scripts/sync-boot.mjs */
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const html = await readFile(path.resolve('index.html'), 'utf8')

const cssMatch = html.match(/<style id="boot-css">([\s\S]*?)<\/style>/)
if (!cssMatch) throw new Error('index.html 缺少 <style id="boot-css">')
const htmlMatch = html.match(/<!-- boot:start -->\s*([\s\S]*?)\s*<!-- boot:end -->/)
if (!htmlMatch) throw new Error('index.html 缺少 boot:start / boot:end 标记')

const css = cssMatch[1].trim()
const markup = htmlMatch[1].trim()
if (!markup.startsWith('<div id="boot"')) throw new Error('boot 标记内应以 <div id="boot"> 开头')

const out = `/* 由 scripts/sync-boot.mjs 从 index.html 生成，勿手改；改 index.html 后重新运行生成脚本。 */
export const BOOT_CSS = ${JSON.stringify(css)}

export const BOOT_HTML = ${JSON.stringify(markup)}
`
await writeFile(path.resolve('src/boot-asset.ts'), out, 'utf8')
console.log('src/boot-asset.ts generated:', css.length, 'css chars,', markup.length, 'html chars')
