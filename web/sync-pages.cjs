// Publish only the committed standalone page. Never copy the source tree or force-push.
const { execFileSync } = require('node:child_process')
const { build } = require('./preview.cjs')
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

  git(['fetch', '--no-tags', 'origin', 'refs/heads/gh-pages'])
  const previous = git(['rev-parse', 'FETCH_HEAD'])
  if (git(['ls-tree', '--name-only', previous]) !== 'index.html') {
    throw Error('发布分支存在其他文件，请检查后再同步')
  }
  if (git(['rev-parse', previous + ':index.html']) === file) {
    console.log('gh-pages 已是最新版本')
    return
  }
  const tree = git(['mktree'], '100644 blob ' + file + '\tindex.html\n')
  const commit = git(['commit-tree', tree, '-p', previous, '-m', '同步团团试玩页 ' + main.slice(0, 7)])
  git(['push', 'origin', commit + ':refs/heads/gh-pages'])
}
sync()
