# 书签索引 · Chrome 新标签页扩展

> 当前版本：1.0.17

把 Chrome 新标签页替换成一个轻量的书签索引页。按 Chrome 原有的「书签栏 / 其他书签 / 移动设备书签」结构浏览，文件夹和下一级书签保持原有层级，不启动本地服务、不上传数据。

## 功能

- **Chrome 原生层级**：三个根目录 tab，每个 tab 只显示下一级文件夹和书签；空文件夹也会显示。
- **实时同步**：通过 `chrome.bookmarks` 直接读写，新增、修改、移动、删除书签后立即刷新。
- **文件夹弹层**：点击文件夹打开当前层级；文件夹名称可点击后直接改名，失焦或回车保存；弹层外框带主题色光晕。
- **拖动排序**：主页面和文件夹弹层里都能拖动卡片，按插入位置实时让位并写回 Chrome；合并与删除都有收拢/补位动画。
- **拖进/拖出文件夹**：书签可拖入文件夹；在弹层里把书签或子文件夹拖到面板外停留 1.5 秒，会自动关闭弹层并将它移到当前文件夹的上一级。
- **拖到垃圾桶删除**：拖动书签或整个文件夹到右下角垃圾桶，确认后从 Chrome 删除；文件夹会连同内容整体删除。右下角可关闭删除时的二次确认。
- **悬停建文件夹**：拖动书签停在另一个书签上 1.5 秒，两张卡片收拢后自动新建文件夹并移入。
- **空文件夹**：空文件夹照常显示；最后一个书签移出后自动删除该文件夹，并播放收拢消失动画。
- **性能优化**：文件夹内使用 `content-visibility` 跳过屏幕外卡片渲染；favicon 懒加载并使用 48px 解码；弹层使用暗色遮罩而非全屏模糊。
- **更小运行时**：使用 Preact 兼容层替代 React 运行时，主脚本从约 290 KB 降到约 85 KB（gzip 约 29 KB）。
- **置顶菜单**：Chrome 置顶与自定义置顶共享 10 个名额，自定义最多 5 个；底部可添加自定义网页。
- **搜索**：Google / Bing / 百度 / DuckDuckGo；点击右侧箭头或回车搜索，`/` 聚焦搜索框。
- **书签查找**：实时搜索全部根目录和文件夹里的书签，结果直接显示在页面 grid 中，支持清空和 `Esc` 退出。
- **字体切换**：footer 右下角可切换字体并强制应用到整个页面（正文、等宽文字、搜索工具名、按钮和输入框）；自动识别当前系统已安装的字体（输入系统显示名或 family 名均可），也支持 Google Fonts；输入到有效字体后会自动应用并保存，无效字体保持默认字体并提示。
- **主题**：自动跟随系统、浅色、深色；下拉菜单带主题色光晕。
- **本地图标**：扩展只通过 Chrome `_favicon` 读取本机网站图标缓存，不请求外部图标服务；优先显示真实网站 logo，缺失时用字标兜底。

## 主题

主题默认跟随系统，也可以点右上角按钮在「自动 / 浅色 / 深色」之间循环切换。两套主题使用同一套布局，只替换颜色、阴影和图标色。

| 浅色主题 | 深色主题 |
| --- | --- |
| ![浅色主题](docs/theme-light.png) | ![深色主题](docs/theme-dark.png) |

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

只申请 `bookmarks`（读写、移动、删除书签）、`favicon`（读取 Chrome 本地网站图标缓存）和 `fontSettings`（读取系统已安装字体列表）。没有 `host_permissions`、账号、遥测或后台上报；主题、置顶和默认分类只保存在本机扩展的 `localStorage`。

## 目录

```
.
├─ public/
│  ├─ manifest.json              扩展清单
│  └─ icons/                     扩展图标
├─ src/
│  ├─ components/                页面组件（StartPage、BookmarkCard、FolderCard、PinMenu、SearchBar 等）
│  ├─ hooks/                     useChromeBookmarks / useTheme / useClock / useOpenTransition
│  ├─ lib/                       Chrome Bookmarks 适配、搜索、字体、存储、mock 等工具
│  ├─ styles.css                 页面样式
│  ├─ main.tsx                   入口
│  └─ App.tsx                    应用根组件
├─ docs/                         主题截图（README 引用）
├─ preview/                      开发过程截图（不参与构建）
├─ dist/                         构建产物（加载已解压扩展时选择它）
├─ index.html                    Vite 页面入口
├─ package.json                 依赖与脚本
├─ package-lock.json
├─ tsconfig.json
├─ vite.config.ts                Vite + Preact 配置
├─ .gitignore
└─ README.md
```
