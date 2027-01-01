// Draws the app icons and the social sharing image into public/ (`pnpm make:brand`).
// The mark is repeated here from src/ui/Brand.tsx and public/favicon.svg: change all three together.
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
const font = readFileSync('node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2').toString('base64')
const mark = (size, pad = 0) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-pad} ${-pad} ${32 + 2 * pad} ${32 + 2 * pad}">
  <rect x="${-pad}" y="${-pad}" width="${32 + 2 * pad}" height="${32 + 2 * pad}" fill="#12151C"/>
  <rect x="7.5" y="10" width="4.5" height="10" rx="2.25" fill="#5596FF"/>
  <rect x="13.75" y="6" width="4.5" height="15" rx="2.25" fill="#FFA94D"/>
  <rect x="20" y="12.5" width="4.5" height="7" rx="2.25" fill="#5596FF"/>
  <rect x="6.5" y="23.5" width="19" height="1.6" rx="0.8" fill="#F3EFE7"/>
</svg>`
const notes = [[60, 40, 210, '#5596FF'], [130, 90, 260, '#5596FF'], [200, 10, 150, '#5596FF'], [330, 120, 200, '#FFA94D'], [400, 30, 120, '#FFA94D'], [470, 170, 170, '#FFA94D']]
const og = `<html><head><style>
@font-face { font-family: M; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 200 800; }
body { margin: 0; width: 1200px; height: 630px; background: #0B0D12; color: #F2F3F6; font-family: M, sans-serif; display: flex; overflow: hidden;
  background-image: radial-gradient(60% 60% at 10% 0%, rgba(85,150,255,.16), transparent 70%), radial-gradient(55% 55% at 95% 0%, rgba(255,169,77,.12), transparent 70%); }
.l { flex: 1; min-width: 0; padding: 72px 0 0 80px; }
.b { display: flex; align-items: center; gap: 18px; font-size: 34px; font-weight: 800; letter-spacing: -0.035em; }
.b svg { border-radius: 16px; }
h1 { margin: 96px 0 0; font-size: 70px; white-space: nowrap; line-height: 1.02; font-weight: 800; letter-spacing: -0.045em; }
h1 span { background: linear-gradient(95deg, #8CB8FF, #FFA94D 80%); -webkit-background-clip: text; color: transparent; }
p { margin: 28px 0 0; font-size: 30px; color: #CBD0DA; max-width: 520px; line-height: 1.35; }
.r { position: relative; flex-shrink: 0; width: 470px; margin: 60px 60px 60px 0; border-radius: 36px; background: #0E1016; border: 1px solid #262B36; overflow: hidden; }
.r i { position: absolute; width: 44px; border-radius: 12px; }
.k { position: absolute; left: 0; right: 0; bottom: 0; height: 120px; background: #F1EEE8; border-top: 3px solid #fff; display: flex; }
.k u { flex: 1; border-right: 2px solid #0E1016; }
</style></head><body>
<div class="l"><div class="b">${mark(64)}Pianoverse</div><h1>Record a song.<br><span>Learn to play it.</span></h1><p>Any song, arranged for piano in three levels, taught with falling notes.</p></div>
<div class="r">${notes.map(([x, y, h, c]) => `<i style="left:${x - 36}px;top:${y}px;height:${h}px;background:${c}"></i>`).join('')}<div class="k">${'<u></u>'.repeat(11)}</div></div>
</body></html>`
const browser = await chromium.launch()
const shot = async (html, width, height, path) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
  await page.setContent(html)
  await page.waitForTimeout(300)
  await page.screenshot({ path })
  await page.close()
}
const icon = (size, pad) => `<html><body style="margin:0">${mark(size, pad)}</body></html>`
await shot(icon(180, 0), 180, 180, 'public/apple-touch-icon.png')
await shot(icon(192, 0), 192, 192, 'public/icon-192.png')
await shot(icon(512, 0), 512, 512, 'public/icon-512.png')
await shot(icon(512, 5), 512, 512, 'public/icon-maskable-512.png')
await shot(og, 1200, 630, 'public/og.png')
await browser.close()
