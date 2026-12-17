import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'

const assets = path.resolve('dist-app/assets')
await mkdir(assets, { recursive: true })
const files = await readdir(assets)
const cssFile = files.find((f) => f.endsWith('.css'))
let cssText = ''
if (cssFile) {
  cssText = await readFile(path.join(assets, cssFile), 'utf8')
  await unlink(path.join(assets, cssFile))
}
const jsFile = files.find((f) => f === 'app.js')
if (!jsFile) throw new Error('dist-app/assets/app.js entry was not produced')
let code = await readFile(path.join(assets, jsFile), 'utf8')
if (cssText) {
  const inject = `const __tianaStyle=document.createElement("style");__tianaStyle.textContent=${JSON.stringify(cssText)};document.head.appendChild(__tianaStyle);\n`
  code = inject + code
}
await writeFile(path.join(assets, jsFile), code, 'utf8')
await unlink(path.resolve('dist-app/index.html')).catch(() => {})
console.log('Tiana entry assets/app.js prepared, CSS inlined:', Boolean(cssText))
