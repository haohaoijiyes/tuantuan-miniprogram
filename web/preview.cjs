// Build a self-contained page from the same WXML, WXSS, scripts and assets as WeChat.
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { buildSite, names } = require('./site.cjs')
const version = 'V2.32.0'
const root = path.resolve(__dirname, '..')
const read = name => fs.readFileSync(path.join(root, name), 'utf8').replace(/\r\n/g, '\n')
const output = path.join(root, 'docs/tuantuan.html')

function loadAssets() {
  const assets = {}
  for (const dir of ['assets/icons', 'assets/room']) {
    for (const file of fs.readdirSync(path.join(root, dir)).sort()) {
      if (!file.endsWith('.png')) continue
      const name = dir + '/' + file
      assets['/' + name] = 'data:image/png;base64,' + fs.readFileSync(path.join(root, name), 'base64')
    }
  }
  assets['/assets/pop.wav'] = 'data:audio/wav;base64,' + fs.readFileSync(path.join(root, 'assets/pop.wav'), 'base64')
  for (const [id,svg] of Object.entries(require('./guests.cjs'))) {
    assets['/assets/room/diner-' + id + '.svg'] = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
  }
  return assets
}

function template(name, dir) {
  // Only project expressions become code. User text is never evaluated or parsed as HTML.
  const expressions = []
  const html = read(dir + '/index.wxml')
    .replace(/{{(.*?)}}/g, (_, code) => {
      const keys = code.replace(/'[^']*'|"[^"]*"|\.\w+/g, '').match(/[a-zA-Z_$][\w$]*/g) || []
      const fields = [...new Set(keys.filter(k => !['item','true','false','null'].includes(k)))]
      expressions.push('({' + fields.join(',') + '}, item) => (' + code + ')')
      return '{{' + (expressions.length - 1) + '}}'
    })
    .replace(/<(\/?)(view|text|block|image)\b/g, (_, slash, tag) =>
      '<' + slash + ({view: 'div', text: 'span', block: 'wx-block', image: 'img'})[tag])
    .replace(/<(textarea|tuantuan-room)\b([^>]*?)\/>/g, '<$1$2></$1>')
    .replace(/ src="/g, ' data-asset="')
    .replace(/aria-role=/g, 'role=')
  const css = read(dir + '/index.wxss')
    .replace(/^page\s*{/m, 'body {')
    .replace(/(\d+(?:\.\d+)?)rpx/g, (_, n) => Number(n) / 100 + 'rem')
  return { markup: '<template id="' + name + '">' + html + '</template>',
    bindings: '[' + expressions.join(',\n') + ']', css }
}

function build() {
  const home = template('home', 'pages/home')
  const room = template('room', 'components/room')
  const base = read('web/base.css')
  const script = `
    'use strict'
    const assets = ${JSON.stringify(loadAssets())}
    const gamesModule = { exports: {} }
    ;(function(module) { ${read('pages/home/games.js')} })(gamesModule)
    const diaryModule = { exports: {} }
    ;(function(module) { ${read('pages/home/diary.js')} })(diaryModule)
    const noteModule = { exports: {} }
    ;(function(module) { ${read('pages/home/notes.js')} })(noteModule)
    let page, room
    ;(function(Page, require) { ${read('pages/home/index.js')} })(
      config => { page = config }, name => {
        if (name === './games') return gamesModule.exports
        if (name === './diary') return diaryModule.exports
        if (name === './notes') return noteModule.exports
        throw Error('Unsupported module: ' + name)
      })
    const daily = { exports: {} }
    ;(function(module) { ${read('components/room/daily.js')} })(daily)
    const progress = { exports: {} }
    ;(function(module) { ${read('components/room/progress.js')} })(progress)
    const restaurant = { exports: {} }
    ;(function(module) { ${read('components/room/restaurant.js')} })(restaurant)
    const farm = { exports: {} }
    ;(function(module, require) { ${read('components/room/farm.js')} })(farm, name => {
      if (name === './restaurant') return restaurant.exports
      if (name === './progress') return progress.exports
      throw Error('Unsupported module: ' + name)
    })
    const market = { exports: {} }
    ;(function(module, require) { ${read('components/room/market.js')} })(market, name => {
      if (name === '../../pages/home/diary') return diaryModule.exports
      if (name === './farm') return farm.exports
      throw Error('Unsupported module: ' + name)
    })
    const marketRequire = name => {
      if (name === './market') return market.exports
      throw Error('Unsupported module: ' + name)
    }
    const kitten = { exports: {} }
    ;(function(module, require) { ${read('components/room/kitten.js')} })(kitten, marketRequire)
    const studio = { exports: {} }
    ;(function(module, require) { ${read('components/room/studio.js')} })(studio, marketRequire)
    const gestures = { exports: {} }
    ;(function(module) { ${read('components/room/gestures.js')} })(gestures)
    ;(function(Component, require) { ${read('components/room/index.js')} })(
      config => { room = config }, name => {
        if (name === './market') return market.exports
        if (name === './farm') return farm.exports
        if (name === './daily') return daily.exports
        if (name === './kitten') return kitten.exports
        if (name === './studio') return studio.exports
        if (name === './gestures') return gestures.exports
        throw Error('Unsupported module: ' + name)
      })
    const homeBindings = ${home.bindings}
    const roomBindings = ${room.bindings}
    ${read('web/browser.js')}
    ${read('web/import.js')}
  `
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#fff1dc">
<link rel="icon" href="data:,">
<title>团团和小狮子 ${version}</title>
<style>${base}\n${home.css}</style>
</head>
<body>
<main></main>
<footer class="backup">
  <button id="export-save" type="button" aria-describedby="backup-info">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>
    </svg>
    导出存档
  </button>
  <button id="import-save" type="button" aria-describedby="backup-info">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 15V3m-5 5 5-5 5 5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>
    </svg>
    导入存档
  </button>
  <input type="file" id="save-file" accept=".json,.txt,application/json,text/plain" hidden>
  <p id="backup-info">含小屋、菜园、背包与日记，明文保存在本机。<br>导入会替换当前存档，请先导出备份。</p>
  <div class="backup-tools">
    <button id="save-as" type="button" hidden>另存文件</button>
    <button id="check-save" type="button">核对文件</button>
    <input type="file" id="check-file" accept=".json,.txt,application/json,text/plain" hidden>
    <button id="text-save" type="button" aria-controls="text-panel" aria-expanded="false">文字备份</button>
  </div>
  <section id="text-panel" hidden aria-label="文字备份">
    <strong id="save-summary"></strong>
    <p>找不到下载文件？复制存档，粘贴到本机笔记并保存。文字含私人日记，请勿转发，留意剪贴板和笔记的云同步。</p>
    <button id="copy-save" type="button">复制本机存档</button>
    <textarea id="manual-copy" aria-label="长按全选并复制存档" readonly hidden></textarea>
    <p>从笔记复制回来，粘到下方核对。核对不会更改进度。</p>
    <textarea id="paste-save" aria-label="粘贴存档文字" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="在这里粘贴完整的存档文字"></textarea>
    <button id="check-text" type="button">核对文字</button>
    <button id="restore-text" type="button" hidden>导入这份文字存档</button>
  </section>
  <div id="previous-save" hidden>
    <button id="undo-import" type="button">还原导入前存档</button>
    <button id="clear-previous" type="button">删除旧备份</button>
  </div>
  <p id="backup-status" role="status"></p>
</footer>
<p id="storage-warning" role="status" hidden>浏览器未开放本地存储，本次游戏进度与日记仅在这次打开时有效。</p>
${home.markup}
${room.markup}
<template id="room-style"><style>${base}\n${room.css}</style></template>
<script type="module">${script.replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>\n`
}

function site() {
  return buildSite(build(), version)
}

function server(basePath = '/', buildFiles = site) {
  return http.createServer((req, res) => {
    const pathname = req.url.split('?')[0]
    const route = pathname.startsWith(basePath) ? pathname.slice(basePath.length) || 'index.html' : ''
    const download = route === 'tuantuan.html'
    if (!download && !names.includes(route)) return res.writeHead(404).end()
    try {
      const body = download ? build() : buildFiles()[route]
      const type = route.endsWith('.png') ? 'image/png' : route === 'sw.js' ? 'text/javascript; charset=utf-8'
        : route.endsWith('.webmanifest') ? 'application/manifest+json' : 'text/html; charset=utf-8'
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Content-Type', type)
      if (download) res.setHeader('Content-Disposition', 'attachment; filename="tuantuan.html"')
      res.end(body)
    } catch (error) {
      res.writeHead(500).end('Preview build failed')
    }
  })
}

if (require.main === module) {
  if (process.argv.includes('--build')) fs.writeFileSync(output, build())
  else server().listen(3000, '0.0.0.0', () => console.log('Tuantuan preview listening on port 3000'))
}

module.exports = { build, output, site, server }
