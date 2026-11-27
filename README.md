<div align="center">
  <img src="assets/icon.svg" alt="合声 UniTune Logo" width="96" height="96" />
  <h1>合声 UniTune</h1>
  <p>跨平台聚合桌面音乐播放器 · 双平台系统级加密留存登录态 · 公开免费音源 · 12 套皮肤商城 · 实时音频动效</p>

  <p>
    <img src="https://img.shields.io/badge/Electron-35.7-47848F?style=flat-square&logo=electron&logoColor=white" alt="Electron" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tests-34%20Passed-22c55e?style=flat-square" alt="Tests" />
    <img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT License" />
  </p>
</div>

---

**合声（UniTune）** 是一款基于 Electron + React + TypeScript 构建的 Windows 独立桌面音乐播放器，专为希望在一个客户端内无缝聚合收听 **QQ 音乐、网易云音乐、哔哩哔哩音乐区、酷狗/酷我、Audius 开源曲库、全球免费电台与本机离线曲库** 的用户设计。

---

## 核心特性

### 1. 多平台独立登录态与双渠道扫码
- **QQ 音乐直出双渠道扫码**：登录弹窗内一键切换 **QQ 扫码** / **微信扫码**（支持长轮询、单飞去重与切码防串台），或使用独立持久化 `partition` 的官方网页安全登录窗；
- **网易云音乐扫码 & 网页登录**：支持 App 扫码与官方网页登录；
- **系统级加密持久化**：所有 Cookie 凭证经 Electron `safeStorage`（Windows DPAPI）加密保存于本机 `secrets.enc.json`，绝不明文落盘；网络波动或超时自动保留本地登录态，多平台歌单缓存相互隔离不覆盖。

### 2. 9 大音源聚合与智能跨源替补
- **商业平台（依赖本人真实登录态）**：QQ 音乐、网易云音乐、酷狗音乐、酷我音乐；
- **公开免费 / 离线音源（免登录直连）**：哔哩哔哩音乐区音频流、Audius 去中心化开源曲库、Radio Browser 全球电台、本机音乐库（MP3 / FLAC / WAV / OGG / M4A + 同名 `.lrc`）、自定义公开 JSON 音源插槽；
- **智能播放与假流拦截**：
  - 统一搜索框并发检索全部已启用音源，支持歌单分页加载（最高 1000 首）与歌单内筛选；
  - 当某首歌曲在原平台无版权或仅限 30 秒试听时，自动/手动跨平台匹配完整可播替补；
  - 自动探测并拦截酷我/酷狗的 5 秒「歌曲已下线」提示语音与非音频错误响应。

### 3. 12 套皮肤商城 + 4 套 Web Audio 实时动效
- **皮肤商城**：内置 **12 套**主流/开源风格皮肤（YesPlayMusic、Apple Music / Cider、Feishin OLED、Salt Player 动态取色、Spotify 暗夜绿、网易云黑胶红、QQ 薄荷白、LX Music 洛雪青竹、B站樱花粉、赛博霓虹、Nord 极光、复古卡带），支持搜索分类、单换首页皮肤或整套联动换肤，支持从网络 URL / JSON 导入自定义皮肤（内置 CSS 注入安全校验与 SSRF 防护）；
- **4 套实时音频动效播放页**（60fps `AnalyserNode` 驱动）：
  1. **流体光晕 + 频谱 + 柔焦歌词**（支持 LRC / 双语译文 / QQ QRC XML 逐字格式解析）；
  2. **经典黑胶 + 环形霓虹声波**（唱针随播停自动抬落）；
  3. **复古卡带机 + 双路 VU 电平表**；
  4. **星空粒子 + 极简专注歌词**。

### 4. 系统托盘面板、桌面歌词与自动更新
- **仿 QQ 音乐系统托盘右键面板**：支持播停、切歌、红心收藏、播放模式、音量调节、打开皮肤商城/设置/账号页、检查更新及彻底退出清理；
- **置顶透明桌面歌词**：双语渐变展示、悬停播控、支持**锁定鼠标穿透（防误触）**；
- **多端快捷操作**：迷你画中画模式、倍速调节（`0.75x ~ 2x`）、全局媒体快捷键与空格键播停；
- **自动检查更新与一键发版推送**：启动静默检查 GitHub 最新版本并推送系统通知；开发者执行 `npm run release -- <版本号>` 即可自动完成校验、提交、打 Tag、推送 `main` 并创建 GitHub Release。

---

## 技术栈与目录结构

- **前端**：React 19 + TypeScript 5.8 + Tailwind CSS v4 + Zustand 5 + Lucide Icons
- **桌面壳与后端**：Electron 35 + esbuild + Node.js 原生 HTTP 流式音频/封面代理（支持 `Range 206`、防盗链头注入、LRU 缓存）
- **测试**：Vitest 3 + QA 全链路自动化审计脚本

```text
├── assets/                  # 应用图标资源（SVG / PNG / ICO）
├── docs/qa/                 # 系统测试计划、56 条测试用例与执行/缺陷报告
├── scripts/                 # Electron 构建、图标生成、桌面快捷方式与 QA 审计脚本
├── src/
│   ├── electron/            # 主进程、preload、加密存储、流式代理、安全登录窗与 9 音源适配器
│   ├── renderer/            # React UI、皮肤商城目录、Web Audio 引擎与 4 套可视化动效
│   └── shared/              # 共享类型、歌词解析器、跨源匹配打分与时长格式化
└── tests/                   # 9 个测试文件共 34 项单元与集成回归测试
```

---

## 快速开始与打包

```bash
# 1. 安装依赖（Windows 下推荐使用 npm）
npm install

# 2. 开发模式运行前端与 Electron
npm run dev
npm run dev:electron

# 3. 质量校验与测试
npm run typecheck   # 前后端 TypeScript 全量类型检查
npm test            # 运行 Vitest 全部 34 项单元测试

# 4. 生产构建与 Windows 绿色打包
npm run build       # 构建前端与 Electron 主进程/preload
npm run pack        # 打包至 release/win-unpacked/
npm run shortcut    # 在桌面生成「合声 UniTune.lnk」快捷方式
npm run release -- 1.2.0 --notes "更新说明"  # 一键升版、校验并自动推送至 GitHub 与 Release
```

---

## 质量保障文档

- [测试计划](docs/qa/01-test-plan.md)
- [系统测试用例集（56 条）](docs/qa/02-test-cases.md)
- [系统测试执行与回归报告](docs/qa/03-test-execution-and-bug-report.md)

---

## 安全与合规声明

1. **本地安全**：主进程、托盘面板、桌面歌词与登录窗均开启 `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true` 与导航域名限制；自定义音源及远程皮肤拉取均拦截内网/回环地址（SSRF 防护）及 CSS 注入。
2. **版权与合规**：商业音乐平台的会员/版权曲目严格依赖用户本人的真实登录态按原有账号权益播放，**本软件不提供任何付费破解、VIP 绕过或 DRM 解密功能**。公开免费音源仅限个人学习、研究与试听使用。
3. **开源协议**：本项目基于 [MIT License](LICENSE) 开源。
