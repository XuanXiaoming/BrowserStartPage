# 书签索引 · Chrome 新标签页扩展

> 当前版本：1.0.11

把 Chrome 新标签页替换成一个轻量的书签索引页。按 Chrome 原有的「书签栏 / 其他书签 / 移动设备书签」结构浏览，文件夹和下一级书签保持原有层级，不启动本地服务、不上传数据。

## 功能

- **Chrome 原生层级**：三个根目录 tab，每个 tab 只显示下一级文件夹和书签；空文件夹也会显示。
- **实时同步**：通过 `chrome.bookmarks` 直接读写，新增、修改、移动、删除书签后立即刷新。
- **文件夹弹层**：点击文件夹打开当前层级；文件夹名称可点击后直接改名，失焦或回车保存；弹层外框带主题色光晕。
- **拖动排序**：主页面和文件夹弹层里都能拖动卡片，按插入位置实时让位并写回 Chrome；合并与删除都有收拢/补位动画。
- **拖进/拖出文件夹**：书签可拖入文件夹；在弹层里把书签或子文件夹拖到面板外停留 1.5 秒，会自动关闭弹层并将它移到当前文件夹的上一级。
- **拖到垃圾桶删除**：拖动书签或整个文件夹到右下角垃圾桶，确认后从 Chrome 删除；文件夹会连同内容整体删除。
- **悬停建文件夹**：拖动书签停在另一个书签上 1.5 秒，两张卡片收拢后自动新建文件夹并移入。
- **空文件夹**：空文件夹照常显示；最后一个书签移出后自动删除该文件夹，并播放收拢消失动画。
- **性能优化**：文件夹内使用 `content-visibility` 跳过屏幕外卡片渲染；favicon 懒加载并使用 48px 解码；弹层使用暗色遮罩而非全屏模糊。
- **置顶菜单**：Chrome 置顶与自定义置顶共享 10 个名额，自定义最多 5 个；底部可添加自定义网页。
- **搜索**：Google / Bing / 百度 / DuckDuckGo，`/` 聚焦搜索框。
- **主题**：自动跟随系统、浅色、深色；下拉菜单带主题色光晕。
- **本地图标**：扩展通过 Chrome `_favicon` 读取本机网站图标缓存，优先显示真实网站 logo，缺失时用字标兜底。

## 安装

```powershell
npm install
npm run build
```

构建产物在 `dist/`，项目不再生成 `.crx` 或签名密钥。

1. 打开 `chrome://extensions`
2. 打开右上角「开发者模式」
3. 点「加载已解压的扩展程序」
4. 选择本目录下的 `dist` 文件夹
5. 新开一个标签页

Chrome 稳定版会忽略命令行 `--load-extension`，请从扩展管理页加载；更新代码后重新执行 `npm run build`，再在扩展管理页点击刷新。

## 开发

```powershell
npm install
npm run dev        # Vite 开发页，普通浏览器使用 mock 书签
npm run typecheck
npm run build
```

## 权限与隐私

只申请 `bookmarks`（读写、移动、删除书签）和 `favicon`（读取 Chrome 本地网站图标缓存）。没有 `host_permissions`、账号、遥测或后台上报；主题、置顶和默认分类只保存在本机扩展的 `localStorage`。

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
├─ dist/                构建产物（加载已解压扩展时选它）
├─ .gitignore
└─ README.md
```
