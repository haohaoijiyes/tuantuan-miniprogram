# 团团双端开发

- 每次版本更新时同步维护 `CHANGELOG.md`，最新版本放在最上面。用几条简短中文说明已完成的功能和重要修复，标明仅限网页或小程序的改动。
- 用户希望每次更新小程序时同步更新手机试玩页。角色、文案、样式、交互和存储逻辑以小程序源码为准，避免在网页复制一份业务逻辑。
- 使用新的 WXML 指令、组件、素材类型、模块或微信接口时，核对并按需扩展 `web/preview.cjs` 和 `web/browser.js`。网页无法模拟的能力需明确标注。
- 更新后在仓库根目录运行 `node web/preview.cjs --build`，把生成的 `docs/tuantuan.html` 与源码一起提交。运行 `node --test tests/*.test.cjs`，有 Playwright 和 Chromium 时按 README 做移动版交互测试。
- 网页试玩只用本地资源。保持心情记录在当前浏览器内，不把微信凭据、工程私有配置或实际用户记录打包进 HTML。
- 需要同步试玩站时，在更新并推送 main 后运行 `node web/sync-pages.cjs`，再核实 gh-pages 分支。该分支仅保留独立的 index.html。站点启用后，分支更新会触发相应托管平台的部署。
