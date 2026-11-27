# 合声 UniTune 全方位软件测试计划

- **被测产品**：合声 UniTune (`unitune-music-player`)
- **测试基线版本**：`1.0.0`（`release/win-unpacked/合声 UniTune.exe`）
- **运行环境基线**：Windows 11 x64 / Electron `35.7.5` / Node.js `v25.2.1` / React `19.1.0` / Vite `6.4.6`
- **测试负责人**：资深软件测试工程师（QA Lead）

---

## 1. 测试目标
对 **合声 UniTune** 进行全栈、系统化质量评估，验证功能完整性、并发稳定性、异常容灾、客户端安全性、打包性能与终端用户体验（UX），**挖掘尚未暴露的隐藏缺陷并给出可落地的优先级改进建议**。

## 2. 测试范围与 7 大测试维度

| 维度 | 测试内容 | 对应模块 |
| :--- | :--- | :--- |
| **1. 功能与业务流程** | 9 大音源搜歌、跨源替补、混排歌单、歌词同步、12 套皮肤商城、托盘控制、桌面歌词 | `sources/*`、`AppStore`、`renderer/components/*` |
| **2. 边界与容灾恢复** | 损坏配置/密文文件恢复、代理并发与 200+ Token 淘汰、无效 Range、畸形歌词/歌名 | `storage/*`、`audioProxy.ts`、`lyrics.ts`、`matcher.ts` |
| **3. 客户端安全与隐私** | Electron `sandbox`/导航拦截/`setWindowOpenHandler`/CSP、SSRF、CSS 注入、DPAPI 加密 | `main.ts`、`loginWindow.ts`、`catalog.ts`、`custom.ts` |
| **4. 性能与资源占用** | 打包体积、`app.asar` 冗余文件、冷启动耗时、配置连续写入延迟、60fps 动效渲染 | `release/win-unpacked`、`CassetteTapeVisualizer` |
| **5. 跨源匹配与算法** | 短歌名误匹配、DJ/伴奏降权、空括号标题、超长音频时长格式化（>1h） | `matcher.ts`、`SourceBadge.tsx` |
| **6. 公网端到端实测** | 网易云/QQ/B站/酷我/酷狗/Audius/电台真实连通、下线语音拦截 | 各平台公网 API |
| **7. UX 与浅色可访问性** | 浅色主题对比度（12 套含 4 套浅色）、弹窗可达性、键盘导航、错误反馈清晰度 | `renderer/components/*`、`index.css` |

## 3. 风险分析矩阵

| 风险点 | 严重度 | 触发场景 | 缓解/验证策略 |
| :--- | :--- | :--- | :--- |
| **Electron 窗口权限过大** | 高 | 未设 `sandbox`、未拦截 `will-navigate` / `setWindowOpenHandler` | 静态安全审计 + 官方登录窗审查 |
| **本地配置文件非原子写** | 高 | 写入中断导致 `store.json` 截断，重启被覆盖丢歌单 | 写入截断 JSON 实测自愈行为 |
| **音频代理 Token 淘汰** | 中 | 播放队列 >200 首后回放旧曲目或切歌触发 404 | 压测注册 205 个 Token 验证淘汰行为 |
| **短歌名跨源误匹配** | 中 | 如 1~2 字歌名命中同歌手完全不同的歌 | 构造单字歌名样本验证 `scoreTrackMatch` |
| **自定义音源/远程皮肤 SSRF** | 中 | 填写 `127.0.0.1` 或内网 IP 探测本机端口 | 构造本地回环 URL 实测 `CustomSource` |
| **浅色皮肤文字/悬停失真** | 中 | 组件硬编码 `hover:bg-white/10` 或 `text-amber-300` | 全仓正则扫描暗色硬编码样式 |
| **打包产物臃肿** | 低-中 | `dist-electron/*.map` 打包进 `app.asar`、依赖重复 | 解析 `app.asar` 索引清单统计体积 |

## 4. 隔离测试环境设计
- 所有自动化测试均在系统临时目录 `os.tmpdir()` 下运行，绝不读写用户真实目录 `%APPDATA%\unitune-music-player`。
- 本地音频测试由脚本动态生成标准 1 秒 44.1kHz PCM WAV 文件、同名 `.lrc` 文件及 0 字节损坏 `.mp3` 文件。
- 安全与并发压测通过本地临时 HTTP 回环服务器及 Mock 对象完成。

## 5. 缺陷定级标准
- **P0（阻断）**：应用崩溃、白屏、用户数据丢失、凭证泄露、核心流程完全不可用。
- **P1（严重）**：主要功能异常（如某平台歌单导入空壳、安全边界缺失、跨源错歌）。
- **P2（一般）**：边缘边界失效（>1 小时格式化异常、长队列 Token 淘汰、非原子写无备份）。
- **UX（体验优化）**：视觉对比度不足、提示信息不够明确、交互缺少反馈或冗余等待。
