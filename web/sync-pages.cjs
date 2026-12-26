// Publish just the generated PWA, with no credentials, user data or source tree.
const { execFileSync } = require('node:child_process')
const { build, site } = require('./preview.cjs')
const { names } = require('./site.cjs')
const root = require('node:path').resolve(__dirname, '..')
const git = (args, input) => execFileSync('git', args, { cwd: root, input, encoding: 'utf8' }).trim()

function sync() {
  const main = git(['rev-parse', 'HEAD'])
  if (git(['ls-remote', 'origin', 'refs/heads/main']).split('\t')[0] !== main) {
    throw Error('请先确认当前提交已同步至 origin/main')
  }
  const file = git(['rev-parse', 'HEAD:docs/tuantuan.html'])
  if (git(['hash-object', '--stdin'], build()) !== file) {
    throw Error('试玩文件和当前源码不一致，请重新生成并提交')
  }
  if (git(['status', '--porcelain', '--', 'web'])) throw Error('请先提交网页文件')
  const files = site()
  if (Object.keys(files).length !== names.length || !names.every(name => Object.hasOwn(files, name))) {
    throw Error('生成的网页文件清单异常')
  }

  git(['fetch', '--no-tags', 'origin', 'refs/heads/gh-pages'])
  const previous = git(['rev-parse', 'FETCH_HEAD'])
  const existing = git(['ls-tree', '--name-only', previous]).split('\n')
  if (existing.some(name => !names.includes(name))) throw Error('发布分支存在其他文件，请检查后再同步')
  const entries = names.map(name => {
    const blob = git(['hash-object', '-w', '--stdin'], files[name])
    return '100644 blob ' + blob + '\t' + name + '\n'
  })
  const tree = git(['mktree'], entries.join(''))
  if (git(['rev-parse', previous + '^{tree}']) === tree) {
    console.log('gh-pages 已是最新版本')
    return
  }
  const commit = git(['commit-tree', tree, '-p', previous, '-m', '同步团团桌面版 ' + main.slice(0, 7)])
  git(['push', 'origin', commit + ':refs/heads/gh-pages'])
}
sync()
