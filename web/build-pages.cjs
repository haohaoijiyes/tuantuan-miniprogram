// Build only the public PWA. No git writes, credentials or other repository files.
const fs = require('node:fs')
const path = require('node:path')
const { site } = require('./preview.cjs')
const { names } = require('./site.cjs')

const files = site()
if (Object.keys(files).length !== names.length || !names.every(name => Object.hasOwn(files, name))) {
  throw Error('Unexpected Pages files')
}
// Require a fresh output directory so old or unrelated files cannot be published.
const output = path.resolve('_site')
fs.mkdirSync(output)
for (const name of names) fs.writeFileSync(path.join(output, name), files[name], { flag: 'wx' })
console.log('Pages files:', names.join(', '))
