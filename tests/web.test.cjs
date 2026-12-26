const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { Script } = require('node:vm')
const { build, output } = require('../web/preview.cjs')

test('offline preview matches current mini program sources', () => {
  const html = build()
  assert.ok(fs.readFileSync(output, 'utf8').replace(/\r\n/g, '\n') === html,
    'Run node web/preview.cjs --build and commit docs/tuantuan.html')
  const script = html.match(/<script type="module">([\s\S]+)<\/script>/)[1]
  new Script(script)
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href="https?:/)
})

test('PWA distribution contains only the app shell, worker, manifest and correct PNGs', () => {
  const { site } = require('../web/preview.cjs')
  const { names } = require('../web/site.cjs')
  const files = site()
  assert.deepEqual(Object.keys(files).sort(), [...names].sort())
  assert.doesNotMatch(build(), /<link rel="manifest"|navigator\.serviceWorker/)
  const manifest = JSON.parse(files['manifest.webmanifest'])
  assert.equal(manifest.id, './')
  assert.equal(manifest.scope, './')
  assert.equal(manifest.start_url, './')
  assert.equal(manifest.display, 'standalone')
  for (const icon of [...manifest.icons, { src: 'icon-180.png', sizes: '180x180' }]) {
    const png = files[icon.src]
    assert.equal(png.subarray(1, 4).toString(), 'PNG')
    assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), icon.sizes)
  }
  assert.match(files['index.html'], /<link rel="apple-touch-icon" href="\.\/icon-180.png">/)
  new Script(files['sw.js'])
  for (const script of files['index.html'].matchAll(/<script type="module">([\s\S]+?)<\/script>/g)) new Script(script[1])
})
