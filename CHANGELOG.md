# Changelog

本文件记录面向用户的重要变更。版本遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

## [0.2.1] - 2026-12-03

### 改进

- 引入 `motion` 动画库重构面板展开/收起编排：点击悬浮胶囊后，胶囊先向右滑出边缘收起，随后完整高度的助手面板从右侧边缘整体横向滑入；收起时先滑出面板再滑回胶囊，支持中途快速打断并适配「减弱动态效果」设置。
- 优化分屏联动与对齐测量：实时测算 LeetCode 页面右侧代码框与调试框边界，使助手面板与代码区上下严格齐平、间距一致，并在展开/收起时同步平滑过渡工作区宽度。

### 修复

- 修复内容脚本库模式构建未注入 `process.env.NODE_ENV` 导致的 `ReferenceError: process is not defined` 运行时报错。
- 修复面板开关状态多信号同步未批处理导致的中间态布局闪跳问题。
- 修复未配置 API Key 显示引导遮罩时无法点击顶部「收起面板」与快捷操作按钮的问题。

## [0.2.0] - 2026-12-03

### 新增

- 支持保存多个 AI 平台账户，并可在设置中随时切换；每个平台独立保存 API Key 和模型名称。
- 新增 OpenAI、Anthropic、Kimi API、Kimi Code Plan、MiniMax CN API、MiniMax CN Token Plan、MiniMax API、MiniMax Token Plan、智谱 GLM（BigModel）与 OpenRouter 预置平台。
- 新增自定义平台支持，可填写名称、Base URL、模型与接口协议（兼容 OpenAI Chat Completions 或 Anthropic Messages），并在测试保存时按需申请域名权限。
- 新增 Anthropic Messages 请求与流式响应适配。
- 新增扩展版本更新检查与面板顶部更新提醒卡片，支持识别 Chrome Web Store 安装与 GitHub Release 更新通道。
- 助手面板新增快捷设置菜单，支持查看当前平台与模型、快速切换深浅色主题、切换隐藏原生 Leet 面板及重置面板宽度。
- 新增 API Key 可用性测试，以及各平台的回归/API 可用性测试与发布版本脚本测试覆盖。
- 请求失败时展示可展开的错误日志，包含实际使用的平台、模型、端点、HTTP 状态、重试次数和请求 ID。
- 新增隐私政策 [PRIVACY.md](PRIVACY.md) 与 Chrome Web Store 上架资料 [CHROMEWEBSTORE.md](CHROMEWEBSTORE.md)。

### 改进

- 升级设置存储结构并自动迁移 v0.1.0 的 DeepSeek/千问配置；为设置与对话历史写入增加串行队列，避免并发写入相互覆盖。
- 助手面板改用 Shadow DOM 样式隔离并优化收起/展开动画、面板宽度记忆、自动高度输入框、代码复制/应用反馈与滚动回到底部按钮。
- 设置弹窗全新排版，新增三态主题选择器（跟随系统/浅色/深色）、未保存改动提示、已配置平台数量徽标与版本显示。
- 支持通过长连接 Port 流式传输对话响应，支持多行 SSE 事件缓冲，并将首字超时由 2.5 秒放宽至 15 秒。
- 增强统一 diff 解析与编辑器应用逻辑，支持多 hunk 补丁、纯新增行及应用前原行上下文校验；自定义平台地址限制为 HTTPS 或本地回环调试地址，删除自定义平台时自动回收闲置域名权限。
- 错误日志自动脱敏所有已保存的 API Key（含 URL 编码形式）；提示词使用独立题目上下文标签与动态代码块围栏隔离。
- 移除未使用的 `activeTab` 权限；发布流程会校验 Git tag、扩展 Manifest 与 package 版本一致性，并使用受支持的 Node.js 版本构建。

### 修复

- 修复切换平台后保存设置时，旧版 `provider` 字段可能覆盖当前平台的问题；现在请求会使用当前所选账户对应的 API Key、模型和端点。
- 修复回答正文中提及行号后紧跟完整代码块时被误判为单行局部修改的问题。
- 修复在读取设置期间取消生成时仍可能发起网络请求的竞态问题。

## [0.1.0] - 2026-09-04

### 新增

- 初始版本，支持在 `leetcode.cn` 中文站的题目页使用 LeetCopilot。
- 根据当前题目、编程语言和编辑器代码生成上下文，支持流式追问解题思路和完整解法。
- 支持 DeepSeek 与千问 API Key、模型名称配置和连接测试。
- 支持隐藏 LeetCode 原生的付费 Leet 助手。
- 支持浅色、深色和跟随系统主题。
- 支持 C、C++、Java、JavaScript、TypeScript 和 Python 代码上下文。

[0.2.1]: https://github.com/Suvern/LeetCopilot/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/Suvern/LeetCopilot/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Suvern/LeetCopilot/releases/tag/v0.1.0
