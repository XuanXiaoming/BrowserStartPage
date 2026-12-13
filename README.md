# 书签索引 · Chrome 新标签页扩展

把 Chrome 新标签页替换成一个轻量的书签索引页：按 Chrome 原有的「书签栏 / 其他书签 / 移动设备书签」层级显示文件夹和下一级书签，支持置顶、编辑、拖动排序、删除、搜索和明暗主题。

- 不启动任何本地服务、不打包 Node 服务端、不轮询
- 通过 `chrome.bookmarks` 直接读写浏览器书签，变更实时同步
- 所有设置只存在本机扩展的 `localStorage`
- 无账号、无遥测、无远程请求（开发模式的 favicon 兜底除外）

## 安装

### 开发版（推荐）

```powershell
cd 'chrome-start-page'
npm install
npm run build
```

1. 打开 `chrome://extensions`
2. 打开右上角「开发者模式」
3. 点「加载已解压的扩展程序」
4. 选择本目录下的 `dist` 文件夹
5. 新开一个标签页

Chrome 稳定版会忽略命令行 `--load-extension`，请按上面步骤从扩展管理页加载。

### CRX

```powershell
npm run package
```

生成：

- `release/bookmark-start-page-extension-v1.0.2.crx`
- `release/bookmark-start-page-extension-v1.0.2.zip`

`.keys/extension.pem` 是打包私钥，第一次打包自动生成；保留它才能保持同一个扩展 ID，不要提交到 Git、也不要删除。

Windows 稳定版 Chrome 默认不允许直接双击安装第三方 CRX；CRX 适合企业策略分发或上传到商店。日常使用「加载已解压的扩展程序」即可。

## 开发

```powershell
npm run dev        # Vite 开发页，普通浏览器预览
npm run typecheck
npm run build
npm run package
```

`npm run dev` 在普通网页里没有 `chrome.bookmarks`，会自动使用 `src/lib/mock.ts` 的示例数据。扩展加载后使用真实 Chrome 书签。

## 交互

- **置顶下拉**：最多 10 个（Chrome 置顶 + 自定义置顶共享名额，自定义最多 5 个）；未保存/取消不会加入。
- **置顶/取消置顶**：卡片 hover 后的图钉按钮；总数达到 10 个时提示先取消一个；只有鼠标悬浮在置顶项上时才滚动长名称。
- **默认分类**：左侧「默认 …」下拉选择每次打开时进入的根书签目录（书签栏 / 其他书签 / 移动设备书签）；右侧 tab 只临时切换，不改变默认值。
- **文件夹**：卡片显示 Chrome 文件夹和数量，点击打开弹层；弹层里的书签支持 hover 放大、编辑、置顶、拖动排序，也可以拖到垃圾桶删除。
- **拖动排序**：主页面和文件夹弹层内都可以把卡片拖到另一张卡片前/后；占位动画和插入位置持久化到 Chrome。
- **删除**：拖动卡片到右下角 180×180 垃圾桶，确认后调用 `chrome.bookmarks.remove`，并同步 Chrome。
- **编辑**：hover 后点铅笔，改名称/网址；保存调用 `chrome.bookmarks.update`，失败会回滚。
- **搜索**：Google / Bing / 百度 / DuckDuckGo，默认 Google；`/` 聚焦搜索框。
- **主题**：自动跟随系统 / 浅色 / 深色循环；两个下拉菜单带主题色光晕。

## 权限与隐私

`manifest.json` 只申请：

- `bookmarks`：读取、编辑、移动、删除 Chrome 书签
- `favicon`：通过 Chrome 本地 `_favicon` 接口读取网站图标缓存

没有 `host_permissions`，没有外部网络请求；`_favicon` 由 Chrome 本地提供。只有普通浏览器 `npm run dev` 模式才会访问 favicon.im / Google / DuckDuckGo 等外部图标源。

## 图标

- 扩展环境优先使用 `chrome.runtime.getURL("_favicon/")?pageUrl=…&size=64`，即 Chrome 自己缓存的网站图标。
- Chrome 没缓存过的站点会显示灰色默认地球，这是 Chrome 的本地兜底，不是网络失败。
- 普通浏览器开发模式才使用 favicon.im、Google s2、DuckDuckGo、站点 `/favicon.ico` 兜底。

## 目录

```
.
├─ public/
│  ├─ manifest.json
│  └─ icons/
├─ src/
│  ├─ components/       页面组件（卡片、文件夹、置顶菜单、删除弹层等）
│  ├─ hooks/            useChromeBookmarks / useTheme / usePins 等
│  ├─ lib/              Chrome Bookmarks API 适配、mock、工具函数
│  ├─ styles.css        页面样式
│  ├─ main.tsx
│  └─ App.tsx
├─ scripts/package-crx.mjs
├─ dist/                构建产物（加载已解压扩展时选它）
├─ release/             CRX / ZIP
├─ .keys/               打包私钥（不要提交）
└─ README.md
```

## 已知限制

- 删除是不可撤销操作；确认前请检查名称和 URL。
- 扩展使用 `chrome_url_overrides.newtab`，只替换新标签页，不修改 Chrome 默认搜索设置。

## 验证

```powershell
npm run typecheck
npm run build
npm run package
```

用 Playwright Chromium 加载 `dist` 验证过：

- 新标签页覆盖生效
- Chrome 文件夹层级显示、打开弹层
- 编辑名称/URL 写回 Chrome
- 拖动排序写回 Chrome
- 文件夹弹层内拖动排序写回 Chrome
- 拖到垃圾桶并确认删除
- 两个下拉菜单光晕、明暗主题、5 列布局、放大 1.2 倍


