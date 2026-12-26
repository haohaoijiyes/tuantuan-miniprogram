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
