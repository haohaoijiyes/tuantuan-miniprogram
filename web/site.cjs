const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const read = name => fs.readFileSync(path.join(__dirname, name))
const text = name => read(name).toString('utf8').replace(/\r\n/g, '\n')
const icons = ['180', '192', '512', 'maskable']
const names = ['index.html', 'manifest.webmanifest', 'sw.js', ...icons.map(size => 'icon-' + size + '.png')]

function buildSite(html, version) {
  const files = {
    'index.html': html.replace('<link rel="icon" href="data:,">', `<link rel="manifest" href="./manifest.webmanifest">
<link rel="icon" href="./icon-192.png" type="image/png">
<link rel="apple-touch-icon" href="./icon-180.png">
<meta name="apple-mobile-web-app-title" content="团团小屋">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<style>${text('pwa.css')}</style>`)
      .replace('<main>', () => text('pwa.html').replace('VERSION_LABEL', version) + '<main>')
      .replace('</body>', () => '<script type="module">\n' + text('pwa.js') + '</script>\n</body>'),
    'manifest.webmanifest': text('manifest.webmanifest'),
  }
  for (const size of icons) files['icon-' + size + '.png'] = read('icons/' + size + '.png')
  const integrity = Object.fromEntries(Object.entries(files).map(([name, bytes]) =>
    [name, 'sha256-' + createHash('sha256').update(bytes).digest('base64')]))
  const worker = text('sw.js')
  const revision = createHash('sha256').update(JSON.stringify(integrity)).update(worker).digest('hex').slice(0, 20)
  files['sw.js'] = 'const REVISION = "' + revision + '"\nconst FILES = ' + JSON.stringify(integrity) + '\n' + worker
  return files
}

module.exports = { buildSite, names }
