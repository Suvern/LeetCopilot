# Chrome Web Store Listing — LeetCopilot

> Last Updated: 2026-12-03

## Store Listing

**Extension Name**
<!-- Must match manifest.json "name". Max 75 characters. -->
LeetCopilot - AI LeetCode Assistant

**Short Description**
<!-- Max 132 characters. Shown in search results and tiles. Be specific about function. -->
在 leetcode.cn 题目页提供 AI 编程提示、代码分析和一键应用修改，自带 DeepSeek、千问等主流或自定义 API Key 即可使用。

**Detailed Description**
<!-- Max 16,000 characters. WRITE FROM A USER'S PERSPECTIVE — what the extension
     does FOR them, not HOW it works. -->

LeetCopilot 把一个 AI 编程助手直接放进你的 LeetCode 题目页。

仅支持 leetcode.cn（中文站）。填入你自己的 API Key 即可使用，支持 DeepSeek、通义千问、
OpenAI、Anthropic、Kimi、MiniMax、智谱 GLM、OpenRouter 以及自定义兼容接口，不需要
注册账号，没有后端服务器。
LeetCopilot 是独立的第三方扩展，与 LeetCode/力扣没有关联，也未获得其赞助或认可。

打开任意一道题目，编辑器旁边会出现一个助手面板。你可以直接提问，也可以用快捷
按钮一键获取：
- 分析思路 — 拆解题目、给出关键点
- 给出提示 — 渐进式提示，不直接给答案
- 检查我的代码 — 指出问题与边界情况
- 解释我的代码 — 逐段梳理逻辑
- 优化复杂度 — 给出时间和空间复杂度更优的写法
- 生成完整解法 — 直接产出可运行的代码

AI 的回复是流式的，逐字打出，不必等待。回复里的完整代码或带行号的局部修改可以一键
应用到编辑器，并支持编辑器撤销。

如果你不想看到 LeetCode 自带的"Leet"付费助手，弹窗里有个开关可以一键隐藏。

使用步骤：
1. 从 Chrome 应用商店安装本扩展
2. 打开任意一道 leetcode.cn 题目
3. 点击工具栏的 LeetCopilot 图标，在弹窗中选择服务商（或添加自定义平台）并填入对应的 API Key
4. 点击"测试并保存"确认配置可用
5. 回到题目页，助手面板会自动出现，开始提问即可

隐私与安全：
- 你的 API Key 只保存在本机的 Chrome 扩展存储中，不会上传到任何中间服务器
- 扩展只把题目信息、你的代码、对话消息发给你自己选择的服务商
- 不收集任何分析数据，不投放广告，不混淆代码，全部源码公开在 GitHub

支持语言：C、C++、Java、JavaScript、TypeScript、Python

需要帮助或提交反馈：https://github.com/Suvern/LeetCopilot/issues

---

LeetCopilot puts an AI coding assistant right next to your LeetCode problem page.

Currently supports leetcode.cn only. Bring your own API key (DeepSeek, 通义千问,
OpenAI, Anthropic, Kimi, MiniMax, 智谱 GLM, OpenRouter, or a custom compatible
endpoint) — no account, no backend, no telemetry.
LeetCopilot is an independent third-party extension and is not affiliated with, sponsored
by, or endorsed by LeetCode.

When you open any problem, a side panel appears next to the editor. You can ask freely
or use the shortcut buttons for:
- Analyze the approach — break down the problem and surface the key insights
- Give a hint — progressive hints without spoiling the answer
- Check my code — spot bugs and edge cases
- Explain my code — walk through your current implementation
- Optimize complexity — propose a faster or leaner solution
- Generate a full solution — drop in runnable code

Replies stream token by token. Full solution code or line-numbered partial edits can be
applied to the editor with one click; undo is supported.

If you want to hide LeetCode's paid "Leet" assistant, there's a toggle in the popup.

How to use:
1. Install LeetCopilot from the Chrome Web Store
2. Open any leetcode.cn problem
3. Click the LeetCopilot toolbar icon, pick a provider (or add a custom endpoint) and paste
   your API key
4. Click "Test & Save" to verify
5. Return to the problem — the assistant panel will appear. Start chatting.

Privacy & safety:
- Your API key is stored only in your browser's local extension storage, never on a
  middleman server
- The extension only sends problem info, your code, and chat messages to the provider
  you selected
- No analytics, no ads, no obfuscation. Full source on GitHub

Supported languages: C, C++, Java, JavaScript, TypeScript, Python

Support & feedback: https://github.com/Suvern/LeetCopilot/issues

**Category**
Developer Tools

**Single Purpose**
Adds an AI-powered assistant panel to LeetCode problem pages that streams coding hints
and applies suggested edits back to the LeetCode editor.

**Primary Language**
Chinese (Simplified) — also documented in English above.

---

## Graphics & Assets

| Asset | Dimensions | Status | Filename / Location |
|-------|-----------|--------|---------------------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `public/leetcopilot-icon-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 PNG | ✅ Ready | `docs/cws/screenshot-1-workspace.png` — Assistant panel beside the problem and editor |
| Screenshot 2 [RECOMMENDED] | 1280×800 PNG | ✅ Ready | `docs/cws/screenshot-2-streaming.png` — Streaming answer with useful content visible |
| Screenshot 3 [RECOMMENDED] | 1280×800 PNG | ✅ Ready | `docs/cws/screenshot-3-settings.png` — Popup settings with secrets hidden |
| Screenshot 4 | 1280×800 or 640×400 | ⬜ Optional | Code suggestion before or after applying it |
| Screenshot 5 | 1280×800 or 640×400 | ⬜ Optional | — |
| Small Promo Tile [RECOMMENDED] | 440×280 PNG | ✅ Ready | `docs/cws/promo-small-440x280.png` |
| Marquee Promo Tile | 1400×560 | ⬜ Optional | — |

### Screenshot Notes
- Capture at exactly 1280×800 (preferred) or 640×400, in PNG or JPEG format.
- Keep the real LeetCode problem, editor, and LeetCopilot panel visible; do not use mockups.
- Use a stable public problem and neutral sample code. Avoid profile details, browser account
  avatars, API keys, tokens, email addresses, notifications, or unrelated extension icons.
- Screenshot 1 should establish the complete workspace. Screenshot 2 should show a readable
  AI answer. Screenshot 3 should show provider/model settings with the API key blank or masked.
- Keep browser zoom and OS scaling consistent across the set. Do not stretch or upscale images.

---

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `storage` | permissions | Saves your provider accounts, API key(s), theme/UI preferences, chat history per problem (capped at 30 messages), and redacted error logs (capped at 50 entries) on your device. None of this leaves your machine except as part of a request you send to the AI provider you selected. |
| `scripting` | permissions | Used to write AI-suggested code edits back into LeetCode's Monaco editor (via `chrome.scripting.executeScript`) when you click "Apply" on a code block in the assistant panel. |
| `management` | permissions | Calls `chrome.management.getSelf()` only to detect whether the extension was installed normally from Chrome Web Store or sideloaded, so update notifications route to the matching release source. |
| `https://leetcode.cn/*` | host_permissions | Required so the content script can inject the assistant panel and read the problem page DOM (title, description, examples, constraints, tags, language, current code) on `https://leetcode.cn/problems/*` pages only. |
| `https://api.github.com/*`, `https://raw.githubusercontent.com/*` | host_permissions | Used solely for read-only extension version update checks against the public `Suvern/LeetCopilot` repository. No user data, API keys, or LeetCode content are sent. |
| Built-in AI provider hosts (`api.deepseek.com`, `dashscope.aliyuncs.com`, `api.openai.com`, `api.anthropic.com`, `api.moonshot.cn`, `api.kimi.com`, `api.minimax.cn`, `api.minimax.io`, `open.bigmodel.cn`, `openrouter.ai`) | host_permissions | Required to call the specific AI provider selected by the user in settings. Only the active provider receives requests containing the user's selected model, problem context, chat messages, and API key. |
| `http://*/*`, `https://*/*` | optional_host_permissions | Not granted on install. Requested per-origin at runtime only when a user explicitly configures and saves/tests a custom OpenAI-compatible or Anthropic-compatible endpoint URL. |

> The `activeTab` permission that was previously declared is **not used** anywhere in
> the source and has been removed in the version prepared for CWS submission. Tab
> access is provided through `host_permissions` + `scripting`, which is the standard
> pattern for inserting-and-editing on a specific site.

---

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** Yes (limited, as detailed below)

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personally identifiable info | No | — | — | — |
| Health info | No | — | — | — |
| Financial info | No | — | — | — |
| Authentication info (API keys) | Yes — entered by user, stored locally only | Only as an authentication header (`Bearer` / `x-api-key`) to the AI provider you selected | Authenticate requests to the AI provider | Only to the AI provider you selected |
| Personal communications | Yes — user prompts and AI replies | Only to your selected AI provider to generate responses | Provide the conversational assistant experience | Only to the AI provider you selected |
| Location | No | — | — | — |
| Web history | No | — | — | — |
| User activity (LeetCode problem context + editor code, only on `leetcode.cn/problems/*`) | Yes — read from the active problem page | Sent to your selected AI provider with each chat request | Build the prompt for the AI assistant | Only to the AI provider you selected |
| Website content (problem title, description, examples, constraints, tags) | Yes — read from the active problem page | Sent to your selected AI provider with each chat request | Build the prompt for the AI assistant | Only to the AI provider you selected |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

---

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
<!-- Publish to a publicly accessible URL. Recommended: GitHub Pages. -->

`https://github.com/Suvern/LeetCopilot/blob/main/PRIVACY.md`

(Raw markdown is acceptable. For a styled page, enable GitHub Pages on the repo and
point to `https://<username>.github.io/LeetCopilot/PRIVACY` — same file.)

> Submission gate: merge and push this policy to `main`, then confirm the URL returns
> HTTP 200 before uploading the ZIP. The policy must be publicly accessible at review time.

---

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name**
Suvern

**Contact Email**
suvern.w@gmail.com

**Support URL**
https://github.com/Suvern/LeetCopilot/issues

**Homepage URL**
https://github.com/Suvern/LeetCopilot

---

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 0.2.1 | 2026-12-03 | Polish drawer expand/collapse two-stage motion choreography, align panel height with LeetCode code+debug panes, fix `process.env.NODE_ENV` content bundle define and setup overlay header z-index. | Draft |
| 0.2.0 | 2026-12-03 | Chrome Web Store release (multi-provider accounts, custom OpenAI/Anthropic endpoints, UI/UX polish with Shadow DOM isolation, multi-hunk diff patching, update check); removed unused `activeTab`, documented all permissions (`storage`, `scripting`, `management`, AI hosts, GitHub update check, optional custom hosts) and data use, and added CWS store graphics. | Draft |

---

## Review Notes

### Known Issues / Limitations
- Only supports `leetcode.cn` (Chinese LeetCode); `leetcode.com` (international) is not
  supported and is listed as TODO in the README. CWS listing should make this clear.
- The "LeetCopilot" name and the description's mention of LeetCode are intended to
  describe a third-party integration, not to imply affiliation with LeetCode/力扣. If
  the review team flags this, consider a name change (e.g., `CN-LeetCopilot`,
  `LeetCode CN Helper`).

### Rejection History
| Date | Reason | Fix Applied | Resubmitted |
|------|--------|-------------|-------------|
| —    | —      | —           | —            |
