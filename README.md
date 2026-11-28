<div align="center">
  <img src="assets/icon.svg" alt="合声 UniTune Logo" width="96" height="96" />
  <h1>合声 UniTune</h1>
  <p>跨平台聚合桌面音乐播放器 · 10 大音源聚合 · 10 段 EQ 与实时动效 · 云同步与 NAS 私有曲库</p>

  <p>
    <img src="https://img.shields.io/badge/Electron-35.7-47848F?style=flat-square&logo=electron&logoColor=white" alt="Electron" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tests-51%20Passed-22c55e?style=flat-square&logo=vitest&logoColor=white" alt="Tests" />
    <img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT License" />
  </p>
</div>

---

**合声（UniTune）** 是一款基于 Electron + React + TypeScript 构建的跨平台桌面聚合音乐播放器（支持 **Windows / macOS / Linux**），专为希望在一个客户端内无缝聚合收听 **QQ 音乐、网易云音乐、哔哩哔哩音乐区、酷狗/酷我、Audius 开源曲库、全球免费电台、本机离线曲库与 NAS 私有曲库** 的用户设计。

---

## 核心特性

### 1. 多平台独立登录态与双渠道扫码
- **QQ 音乐直出双渠道扫码**：登录弹窗内一键切换 **QQ 扫码** / **微信扫码**（支持长轮询、单飞去重与切码防串台），或使用独立持久化 `partition` 的官方网页安全登录窗；
- **网易云音乐扫码 & 网页登录**：支持 App 扫码与官方网页登录；
- **系统级加密持久化**：所有 Cookie、NAS 密码与云同步凭据均经 Electron `safeStorage`（Windows DPAPI）加密保存于本机 `secrets.enc.json`，绝不明文落盘或写入备份文件。

### 2. 10 大音源聚合、NAS 私有曲库与智能替补
- **商业平台（依赖本人真实登录态）**：QQ 音乐、网易云音乐、酷狗音乐、酷我音乐；
- **公开免费 / 离线 / 私有音源**：哔哩哔哩音乐区音频流、Audius 去中心化开源曲库、Radio Browser 全球电台、本机音乐库（MP3 / FLAC / WAV / OGG / M4A + 文件夹自动监听 + 歌手/专辑分类 + 一键补全封面）、**NAS 私有曲库（Navidrome / Subsonic API 与 WebDAV）**、自定义公开 JSON 音源插槽；
- **智能播放与效率工具**：
  - 统一搜索框并发检索全部已启用音源（支持搜索历史、**同名跨源折叠聚合**、**音源优先级排序**）；
  - 歌单支持 **一键批量替补灰歌**、编辑名称/简介/封面、去重、拖拽排序、导入/导出 `.m3u8` 与千首长列表**窗口虚拟滚动**；
  - 列表行支持右键菜单与更多操作按钮（下一首播放、加入队尾、换源、搜歌手/专辑），自动拦截 5 秒下线提示语音与非音频错误响应。

### 3. 10 段 EQ 音效、断点续播与 4 套实时动效
- **专业听感管线**：内置 **10 段均衡器（EQ + 9 套预设）**、**跨平台响度均衡（动态压缩）**、**切歌淡入淡出（Crossfade）** 与音频输出设备切换；
- **断点续播、历史统计与睡眠定时**：重启自动恢复上次队列与播放进度，记录个人听歌报告（累计时长、最常听 Top 10、最爱歌手与音源分布），支持定时暂停/完全退出；
- **12 套皮肤商城 + 4 套 Web Audio 60fps 动效**：流体光晕、经典黑胶、复古卡带 VU 表、星空粒子，支持跨源自动补词、手动搜词替换、时间轴偏移微调（±0.5s）与双语译文切换。

### 4. Windows 深度融合、云同步与自动更新
- **系统托盘、SMTC 与自定义全局热键**：接入 Windows 媒体控制（MediaSession / SMTC），支持自定义全局快捷键、**老板键（一键隐藏并暂停）**、开机自启与关闭行为选择；
- **置顶桌面歌词**：可自定义字号、渐变色、透明度与译文显示，自动记住上次拖动停靠位置并支持锁定鼠标穿透；
- **边听边存离线缓存 & 多设备云同步**：流式代理支持本地 LRU 缓存（断网照样播），支持 **WebDAV / GitHub 私密 Gist** 云端同步歌单与配置；
- **应用内更新与一键发版**：支持 GitHub 检查更新、实时下载进度（百分比/大小/网速）与一键安装启动，支持 Windows（NSIS / 绿色版）、macOS（DMG）与 Linux（AppImage / DEB）。

---

## 技术栈与目录结构

- **前端**：React 19 + TypeScript 5.8 + Tailwind CSS v4 + Zustand 5 + Lucide Icons
- **桌面壳与后端**：Electron 35 + esbuild + Node.js 原生 HTTP 流式音频代理
- **测试**：Vitest 3（15 个测试文件共 51 项单元与集成回归测试）

```text
├── assets/                  # 应用图标资源（SVG / PNG / ICO）
├── docs/                    # QA 测试文档与跨平台 GitHub Actions 工作流模板
├── scripts/                 # Electron 构建、图标生成与自动发版脚本
├── src/
│   ├── electron/            # 主进程、preload、加密存储、缓存代理、云同步与 10 音源适配器
│   ├── renderer/            # React 桌面 UI、EQ/Web Audio 引擎、皮肤商城与 4 套动效
│   └── shared/              # 共享类型、歌词解析、M3U8 解析、跨源匹配与 EQ 预设
└── tests/                   # 15 个测试文件共 51 项单元与集成回归测试
```

---

## 快速开始与打包

```bash
# 1. 安装依赖
npm install

# 2. 开发模式运行前端与 Electron
npm run dev
npm run dev:electron

# 3. 质量校验与测试
npm run typecheck   # 前后端 TypeScript 全量类型检查
npm test            # 运行 Vitest 全部单元测试
npm run build       # 构建 Web 与 Electron 主进程

# 4. 桌面端打包
npm run pack        # Windows 绿色免安装版
npm run pack:nsis   # Windows NSIS 安装包
npm run pack:mac    # macOS DMG
npm run pack:linux  # Linux AppImage / DEB
```

---

## 安全与合规声明

1. **本地安全**：主进程、托盘面板、桌面歌词与登录窗均开启 `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true` 与导航域名限制。
2. **版权与合规**：商业音乐平台的会员/版权曲目严格依赖用户本人的真实登录态按原有账号权益播放，**本软件不提供任何付费破解、VIP 绕过或 DRM 解密功能**。公开免费音源仅限个人学习、研究与试听使用。
3. **开源协议**：本项目基于 [MIT License](LICENSE) 开源。
