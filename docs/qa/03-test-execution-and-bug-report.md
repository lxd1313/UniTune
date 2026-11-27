# 合声 UniTune 系统测试执行与缺陷 / UX 评估报告

- **被测基线**：`unitune-music-player@1.0.0`（`release/win-unpacked/合声 UniTune.exe`，解包体积 `363.41 MB`）
- **测试执行时间**：2026-11-27
- **测试方法**：基线回归单测（29 项）+ QA 专项自动化实测（8 组，`scripts/qa-audit.ts`）+ 静态安全与可读性审计

---

## 一、 执行摘要与五维质量评分

| 质量维度 | 评分 | 核心评价 |
| :--- | :---: | :--- |
| **核心功能完整性** | 4.5 / 5 | 9 音源聚合、双平台加密登录、QQ/微信扫码、QRC 歌词、12 套皮肤与托盘面板均已闭环可用 |
| **稳定性与容灾** | 4.0 / 5 | 并发搜歌、切歌防竞态、音频代理 20 并发通过；但 `store.json` 损坏直接覆盖无备份 |
| **客户端安全性** | 3.5 / 5 | `safeStorage` 加密与 CSS 注入拦截（5/5）表现良好；但 Electron 导航拦截与 SSRF 防护缺失 |
| **性能与打包** | 4.2 / 5 | 冷启动（含 1.5s 冒烟等待）`2605ms`，代理 20 并发 `41ms`；`Audius` 首次搜歌 `6114ms` 偏慢，含 `.map` 文件 |
| **用户体验（UX）** | 4.0 / 5 | 暗色皮肤与动效质感优秀；但 4 套浅色皮肤下存在硬编码暗色样式、大歌单 200 首静默截断等问题 |

---

## 二、 自动化测试与实测统计

### 1. 既有自动化基线（全部通过）
- `npm run typecheck`：**通过**（前后端 0 错误）
- `npm test`：**通过**（8 个测试文件，**29/29** 全部通过，耗时 `5.75s`）

### 2. QA 专项自动化实测结果（`scripts/qa-audit.ts`）
| 实测项 | 关键实测数据 | 结论 |
| :--- | :--- | :--- |
| **存储容灾与性能** | 连续写 50 次配置仅 `27ms`；损坏 `secrets.enc.json` 安全跳过；损坏 `store.json` 直接覆写且无 `.bak` | **发现 P2 缺陷** |
| **音频代理压测与边界** | 20 路并发 `206` 仅 `41ms`；越界/非法 Range 返回 `416`；无效路径 `404`；205 次注册后第 1 个 Token 淘汰（`404`） | **发现 P2 边界风险** |
| **本地音乐全链路** | 真实 2s WAV + 同名 `.lrc` + 0 字节损坏 MP3 扫描共 `2` 条未崩溃；代理 HTTP `200`；解析 `2` 行歌词 | **通过** |
| **算法与边界** | `爱` vs `可爱女人` 同歌手得分 `66`（超过 `65` 阈值）；空括号 `(Live)` 归为空串；畸形 XML 正常解析 | **发现 P1 匹配缺陷** |
| **安全与注入拦截** | 5/5 CSS 注入全部拦截；`CustomSource` 允许请求 `127.0.0.1` 回环端口（`ssrfHit: true`） | **发现 P1 安全缺陷** |
| **公网 7 源并发检索** | 网易云 `468ms`、QQ `545ms`、B站 `596ms`、酷狗 `333ms`、酷我 `466ms`、电台 `976ms`、Audius `6114ms` | **通过**（Audius 偏慢） |
| **苦茶子与酷狗导入** | 网易云《苦茶子》直出 `exhigh`；酷我 81KB 下线语音被拦截；酷狗导入歌单返回 `0` 首空曲目 | **发现 P1 功能缺陷** |
| **打包与冷启动** | 解包 `363.41 MB`（`app.asar` 63.26MB，含 231KB `.map`）；`--smoke-test` 含 1.5s 等待总耗时 `2605ms` | **发现 P2 优化项** |

---

## 三、 新发现的未修复缺陷清单（含证据与修复建议）

### P1 级（严重功能与安全缺陷）

#### [BUG-QA-01] 酷狗「按链接/ID 导入歌单」为空壳实现，始终返回 0 首歌曲
- **位置**：[src/electron/sources/kugou.ts](file:///d:/codex%20工作空间/音乐播放器/src/electron/sources/kugou.ts#L186-L198)、[src/renderer/components/AccountsView.tsx](file:///d:/codex%20工作空间/音乐播放器/src/renderer/components/AccountsView.tsx#L156)
- **实测证据**：调用 `kugou.importPlaylistByUrl('123456')` 返回 `tracks: []`（`kugouImportPlaylistReturnedTracks: 0`）。
- **用户影响**：账号页下拉框允许用户选择「酷狗音乐」导入歌单，导入后却创建出一个 0 首歌的空歌单，且提示“已导入歌单”。
- **修复建议**：对接酷狗公开歌单接口拉取真实歌单名与曲目，或在未实现前从 `AccountsView` 导入源选项中移除酷狗并明确提示暂不支持。

#### [BUG-QA-02] 短歌名（1~2 字）同歌手跨源替补存在较高误匹配率
- **位置**：[src/shared/matcher.ts](file:///d:/codex%20工作空间/音乐播放器/src/shared/matcher.ts#L33-L40)
- **实测证据**：`scoreTrackMatch({ title: '爱', artists: ['周杰伦'] }, { title: '可爱女人', artists: ['周杰伦'] })` 得分 **`66` 分**，高于 `pickBestReplacement` 默认阈值 `65`。
- **用户影响**：跨源自动替补 1~2 字短歌名（如《爱》《光》《雨》）时，可能错误匹配并播放同歌手另一首名字包含该字的完全不同歌曲。
- **修复建议**：当 `targetTitle.length <= 2` 时禁用子串包含加分（仅允许精确相等），或要求 `candTitle` 与 `targetTitle` 长度比值合理，同时严格校验时长差。

#### [BUG-QA-03] Electron 窗口缺少 `sandbox`、`will-navigate`、`setWindowOpenHandler` 与 CSP 安全防护
- **位置**：[src/electron/main.ts](file:///d:/codex%20工作空间/音乐播放器/src/electron/main.ts#L112-L121)、[src/electron/auth/loginWindow.ts](file:///d:/codex%20工作空间/音乐播放器/src/electron/auth/loginWindow.ts#L27-L32)、[index.html](file:///d:/codex%20工作空间/音乐播放器/index.html)
- **实测证据**：静态审计确认 `mainWindow` 设 `sandbox: false` 且未注册 `setWindowOpenHandler` / `will-navigate` 拦截；`loginWindow` 未启用 `sandbox: true` 且未拦截外部协议跳转（如恶意网页拉起 `ms-msdt:` 等系统协议）。
- **修复建议**：为主窗口与官方登录窗启用 `sandbox: true`（主进程预加载仅通过标准 IPC 通信，不直接依赖 Node 模块），注册 `setWindowOpenHandler(() => ({ action: 'deny' }))` 并限制 `will-navigate` 允许域名白名单；在 `index.html` 补充严格的 CSP 头。

#### [BUG-QA-04] 自定义音源与远程皮肤导入缺少内网/回环地址 SSRF 校验
- **位置**：[src/electron/sources/custom.ts](file:///d:/codex%20工作空间/音乐播放器/src/electron/sources/custom.ts#L35-L36)、[src/electron/main.ts](file:///d:/codex%20工作空间/音乐播放器/src/electron/main.ts#L420-L437)
- **实测证据**：`CustomSource` 配置 `http://127.0.0.1:<port>/probe` 时成功触发本地服务（`customSourceAllowsLoopbackSsrf: true`）；`skins:fetchRemote` 仅校验了 `http/https` 协议，未拦截 `localhost`、`127.0.0.1`、`10.*`、`192.168.*`、`169.254.169.254`。
- **修复建议**：抽离公共 `assertSafePublicUrl(url)` 工具，校验协议及解析后的主机名/IP，拒绝私有网段、回环与链路本地地址。

---

### P2 级（一般缺陷与健壮性隐患）

#### [BUG-QA-05] `store.json` 损坏直接静默覆写，无 `.bak` 备份且非原子写入
- **位置**：[src/electron/storage/appStore.ts](file:///d:/codex%20工作空间/音乐播放器/src/electron/storage/appStore.ts#L115-L137)
- **实测证据**：写入截断 JSON 后实例化 `AppStore`，`corruptedStoreOverwrittenWithoutBackup: true`，原损坏文件被默认配置直接覆盖。
- **修复建议**：解析失败时先将原文件备份为 `store.json.bak.<timestamp>`；`save()` 改为先写 `store.json.tmp` 再 `fs.renameSync` 原子替换。

#### [BUG-QA-06] 4 套浅色皮肤下存在大量硬编码暗色 Tailwind 类，导致对比度与悬停态失真
- **位置**：共命中 11 个渲染组件（如 [TrackList.tsx](file:///d:/codex%20工作空间/音乐播放器/src/renderer/components/TrackList.tsx)、[MiniPlayer.tsx](file:///d:/codex%20工作空间/音乐播放器/src/renderer/components/MiniPlayer.tsx)、[LoginDialog.tsx](file:///d:/codex%20工作空间/音乐播放器/src/renderer/components/LoginDialog.tsx)、[AccountsView.tsx](file:///d:/codex%20工作空间/音乐播放器/src/renderer/components/AccountsView.tsx) 等）。
- **典型表现**：
  - `hover:bg-white/10` 在白底浅色皮肤（如 `纯净浅色流光`、`洛雪青竹`、`樱花粉彩`）几乎无悬停反馈；
  - `LoginDialog.tsx` 已登录提示条的 `text-emerald-300`、VIP 标签的 `text-amber-300` 在白色/浅绿背景上文字发虚难辨认；
  - `bg-slate-800/80` 默认专辑占位框在浅色皮肤中显得过于突兀。
- **修复建议**：将悬浮底色与状态提示文字替换为 CSS 变量或 `color-mix(in srgb, var(--text-primary) 8%, transparent)`，对浅色模式单独调高文字饱和度。

#### [BUG-QA-07] 长音频（>1 小时）时间格式化显示为 `61:05`，未按 `HH:MM:SS` 进位
- **位置**：[src/renderer/components/SourceBadge.tsx](file:///d:/codex%20工作空间/音乐播放器/src/renderer/components/SourceBadge.tsx#L40-L46)
- **表现**：B站长音乐合集、播客或本地无损整轨（如 3665 秒）会显示 `61:05` 而非 `01:01:05`。
- **修复建议**：当 `total >= 3600` 时格式化为 `HH:MM:SS`。

#### [BUG-QA-08] 音频代理流 Token 上限固定 200 且按插入顺序直接淘汰
- **位置**：[src/electron/proxy/audioProxy.ts](file:///d:/codex%20工作空间/音乐播放器/src/electron/proxy/audioProxy.ts#L31-L105)
- **实测证据**：连续注册 205 个流后，第 1 个 URL 立即返回 `404`。虽然常规场景逐首切歌只注册当前曲目，但若快速预热或长期挂载，存在边界淘汰风险；同时远端直链多有时效性，应结合 LRU（访问续期）策略与过期提示。

#### [BUG-QA-09] 打包产物包含 `231KB` Sourcemap 且未裁剪多语言/冗余资源
- **位置**：[scripts/build-electron.mjs](file:///d:/codex%20工作空间/音乐播放器/scripts/build-electron.mjs#L16-L27)
- **实测证据**：`dist-electron/` 生成的 `main.mjs.map`（224KB）与 `preload.cjs.map`（7KB）均被打进生产包 `app.asar`。
- **修复建议**：生产构建时根据环境变量关闭 `sourcemap` 或排除 `**/*.map` 不打进 `app.asar`。

---

## 四、 用户体验（UX）深度走查与优化建议

1. **[UX-01] 歌单 200 首静默截断提示缺失**
   - [netease.ts](file:///d:/codex%20工作空间/音乐播放器/src/electron/sources/netease.ts#L425) 与 [qqmusic.ts](file:///d:/codex%20工作空间/音乐播放器/src/electron/sources/qqmusic.ts#L525) 获取歌单歌曲均写死 `limit: 200`。老用户的「我喜欢的音乐」常有 500~2000 首歌，当前仅展示前 200 首且没有任何分页加载或提示，用户会误以为歌曲同步丢了。建议增加分页拉取或“已加载前 200 首 / 加载更多”按钮。
2. **[UX-02] 本地扫描遇到无权限子目录直接中断**
   - [local.ts](file:///d:/codex%20工作空间/音乐播放器/src/electron/sources/local.ts#L18-L26) 的 `walkAudioFiles` 使用 `fs.readdirSync` 未包裹单个目录级 `try/catch`，若用户选了包含系统受保护子目录（如 `System Volume Information`）的盘符根路径，会直接抛出 `EPERM` 中断整个本地库扫描。
3. **[UX-03] 大本地曲库封面 Base64 内存占用**
   - [local.ts](file:///d:/codex%20工作空间/音乐播放器/src/electron/sources/local.ts#L75) 为每首本地歌曲将内嵌封面转为 Base64 字符串随 IPC 全量传给渲染进程，若曲库达 1000 首且内嵌高清大图，会占用数百 MB 内存。建议将封面缓存到本地临时文件或通过 `AudioProxyServer` 按需提供图片路由。
4. **[UX-04] 连续不可播歌曲时的连播体验**
   - 当前播放队列若遇到一首无版权且无替补的歌曲会停住并弹出提示。建议增加“连续不可播自动跳过下一首（最多连续跳过 3 首防死循环）”设置项，提升歌单后台连播流畅度。
5. **[UX-05] `Audius` 节点发现首次耗时较长（6.1 秒）**
   - 实测搜索耗时 `6114ms`，建议在应用启动后后台预热 `getApiHost()` 节点并并发测速缓存最快节点，避免首次搜索拖慢感受。
6. **[UX-06] 皮肤商城操作引导与「恢复默认」便捷性**
   - 当前「皮肤商城」卡片信息丰富，但若用户从网络导入或修改过多配色后想一键回到出厂默认，缺少明显的「恢复出厂默认皮肤与动效」按钮，可在商城顶部补充。

---

## 五、 第二轮回归验证结果（全部缺陷与 UX 项已修复关闭）

- **基线与新增回归单测**：`npm run typecheck`（0 错误）、`npm test`（9 个测试文件共 **34/34** 全部通过，含新增 [tests/qaFixes.test.ts](file:///d:/codex%20工作空间/音乐播放器/tests/qaFixes.test.ts) 5 项测试）。
- **QA 专项复测结果（`scripts/qa-audit.ts`）**：
  - `BUG-QA-01`（酷狗歌单导入）：实测公开歌单 `125032` 成功返回 `10` 首曲目；
  - `BUG-QA-02`（短歌名跨源误匹配）：《爱》vs《可爱女人》得分从 `66` 降为 `0`（`shortTitleWouldFalseMatchAtThreshold65: false`）；
  - `BUG-QA-03`（Electron 安全边界）：主窗口与登录窗均启用 `sandbox: true`、`setWindowOpenHandler`、`will-navigate` 与 CSP；
  - `BUG-QA-04`（SSRF 防护）：`CustomSource` 与远程皮肤拉取均已通过 `assertSafePublicUrl` 拦截内网/回环地址（`customSourceAllowsLoopbackSsrf: false`）；
  - `BUG-QA-05`（配置容灾）：`store.json` 损坏时自动生成 `.bak` 备份并通过 `.tmp` 原子重命名写盘（`corruptedStoreOverwrittenWithoutBackup: false`）；
  - `BUG-QA-06`（浅色皮肤对比度）：11 个渲染组件暗色硬编码类已全部替换为语义变量与工具类（`lightThemeHardcodedDarkUtilityFiles: []`）；
  - `BUG-QA-07`（超长时长格式化）：`formatTime(3665)` 正确输出 `01:01:05`；
  - `BUG-QA-08`（代理 LRU 与本地封面缓存）：上限升至 `500` 且活跃流自动续期，本地封面改由 `/cover/<hash>` 提供；
  - `BUG-QA-09`（生产包去 Sourcemap）：`dist-electron/` 仅含 `main.mjs`（122KB）与 `preload.cjs`（4KB），零 `.map` 残留；
  - `UX-01 ~ UX-06`：已实现网易云/QQ 歌单分页加载（最多 1000 首）与歌单内搜索过滤、本地目录无权限容错跳过、`Audius` 节点预热（首次搜歌从 `6114ms` 降至 `1948ms`）、单曲循环复用音频流与连续不可播自动跳下一首、皮肤商城「恢复默认外观」按钮、播放队列清空与单曲移出、进度条拖拽预览及全屏红心/模式按钮。
- **新版打包与实机冒烟**：`npx electron-builder --win --dir` 与 `npm run shortcut` 成功，`合声 UniTune.exe --smoke-test` 退出码 `0`（`{"smokeTest":true,"proxyPort":45767,"sourcesCount":9,"safeStorageAvailable":true}`，冷启动含 1.5s 等待共 `2602ms`）。

