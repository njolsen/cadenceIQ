'use strict'

// Builds the brand files in public/ from src/components/brandPaths.json (CIQ-69):
//   public/brand/{mark,mark-white,wordmark,wordmark-white}.svg  the logo for anywhere outside the app
//   public/favicon.svg, favicon-32.png                          the browser tab
//   public/apple-touch-icon.png (180), icon-192.png, icon-512.png, icon-maskable-512.png
//   public/manifest.webmanifest                                  name, colours, icons (home screen, CIQ-32)
//   ios/App/App/Assets.xcassets: AppIcon (1024, opaque, square) and Splash (2732, the mark small) for the iPhone app (CIQ-204)
// Colours come from src/styles/tokens.css. PNGs are drawn by Chromium through Playwright:
//   node scripts/brand_assets.cjs        (NODE_PATH must reach a playwright install)

const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

const root = path.join(__dirname, '..')
const pub = p => path.join(root, 'public', p)
const BRAND = JSON.parse(fs.readFileSync(path.join(root, 'src/components/brandPaths.json'), 'utf8'))
const tokens = fs.readFileSync(path.join(root, 'src/styles/tokens.css'), 'utf8')
const token = name => {
  const m = tokens.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`))
  if (!m) throw new Error(`No --color-${name} in tokens.css`)
  return m[1]
}
const C = { navy: token('navy'), blue: token('blue'), pink: token('pink'), white: '#FFFFFF' }

const [, , MW, MH] = BRAND.markViewBox.split(' ').map(Number)
const markPaths = ink => `<path fill="${ink}" d="${BRAND.mark.navy}"/><path fill="${C.blue}" d="${BRAND.mark.blue}"/><path fill="${C.pink}" d="${BRAND.mark.pink}"/>`
const svgDoc = (viewBox, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>\n`

// The mark centred on a navy square, the mark filling `fill` of the side; rounded: corner radius share.
function icon(size, fill, rounded) {
  const scale = (size * fill) / Math.max(MW, MH)
  const x = (size - MW * scale) / 2
  const y = (size - MH * scale) / 2
  const r = rounded ? size * rounded : 0
  return svgDoc(`0 0 ${size} ${size}`, `<rect width="${size}" height="${size}" rx="${r}" fill="${C.navy}"/><g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(5)})">${markPaths(C.white)}</g>`)
}

async function png(browser, svg, size, file, { opaque = false, to = pub } = {}) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`)
  await page.screenshot({ path: to(file), omitBackground: !opaque }) // App Store icons may not have transparency
  await page.close()
}

async function main() {
  fs.mkdirSync(pub('brand'), { recursive: true })
  fs.writeFileSync(pub('brand/mark.svg'), svgDoc(BRAND.markViewBox, markPaths(C.navy)))
  fs.writeFileSync(pub('brand/mark-white.svg'), svgDoc(BRAND.markViewBox, markPaths(C.white)))
  const word = ink => svgDoc(BRAND.wordmarkViewBox, `${markPaths(ink)}<path fill="${ink}" d="${BRAND.lettering.navy}"/><path fill="${C.blue}" d="${BRAND.lettering.blue}"/>`)
  fs.writeFileSync(pub('brand/wordmark.svg'), word(C.navy))
  fs.writeFileSync(pub('brand/wordmark-white.svg'), word(C.white))

  const favicon = icon(64, 0.84, 0.22) // small sizes: the mark as big as it goes
  fs.writeFileSync(pub('favicon.svg'), favicon)
  const browser = await chromium.launch()
  await png(browser, favicon, 32, 'favicon-32.png')
  await png(browser, icon(180, 0.66, 0), 180, 'apple-touch-icon.png') // iOS rounds the corners itself
  await png(browser, icon(192, 0.66, 0.2), 192, 'icon-192.png')
  await png(browser, icon(512, 0.66, 0.2), 512, 'icon-512.png')
  await png(browser, icon(512, 0.5, 0), 512, 'icon-maskable-512.png') // Android crops to its own shape
  const ios = p => path.join(root, 'ios/App/App/Assets.xcassets', p)
  if (fs.existsSync(ios('.'))) {
    await png(browser, icon(1024, 0.62, 0), 1024, 'AppIcon.appiconset/AppIcon-512@2x.png', { opaque: true, to: ios }) // iOS rounds it
    for (const n of ['', '-1', '-2']) await png(browser, icon(2732, 0.16, 0), 2732, `Splash.imageset/splash-2732x2732${n}.png`, { opaque: true, to: ios })
  }
  await browser.close()

  fs.writeFileSync(pub('manifest.webmanifest'), JSON.stringify({
    name: 'CadenceIQ',
    short_name: 'CadenceIQ',
    description: 'Coaching that knows how you slept and what your bike needs.',
    start_url: '/athlete',
    scope: '/',
    display: 'standalone',
    background_color: C.navy,
    theme_color: C.navy,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }, null, 2) + '\n')
}

main().catch(err => { console.error(err.message); process.exit(1) })
