# FLY AI Media · 公开版 · v0.4.2

面向个人与外部用户：多媒体生成、视觉生产与评审。


## v0.4.1 评审画廊

视觉生产自动化 v3.4.15 支持多模型同图位对照、整套总览与紧凑评审。点击模型名称可单看一套。重做和不通过保留原图，切换筛选可查找不同状态。评完点「下一步」复制短指令，发回原 Codex 对话。向同事分享文字明细可选「复制评审结果」。浏览和复制在本机进行，Amazon 商品页排版预览需另行同意。历史画廊请让 Codex 用新版脚本刷新原评审页，保留原记录。

## v0.4.0 自动选择生成通道

Windows 和 macOS 安装一个插件即可，无需额外安装网关 Skill。默认 Auto 优先用运行中的 FLY AI App。App 未运行或不支持指定能力时，在提交前转为独立直连。直连需要单独配置 FLY API Key 和保存目录，不读取 App 密钥。直连结果保存在本机，不会自动同步到 App。认证异常或提交结果不明时停止，不跨通道重发。

可直接告诉 Codex「只用 App」「只用插件直连」或「自动选择」。在 fly-ai-universal 目录执行 `node scripts/fly-ai.mjs route status` 可免费检查。单次强制通道用 `node scripts/fly-ai.mjs --route app system config-check` 或 `--route direct`，也可用环境变量 FLY_AI_ROUTE 设置默认值。已提交的任务始终回原通道续查。批量任务保持各自的通道，自动模式并发上限为 4。

本包包含通用媒体和视觉生产自动化。通用媒体通过 FLY API 生成和处理图片、视频、动作迁移、音乐及配音；不需要安装 FLY AI 工作台。视觉生产可以从提供的需求和素材开始，继续制作、评审、返工和交付。本包不内置部门需求接入、读表、排期或 Atlas 自动定位；飞书回填或归档需要用户主动提供目标和授权。

视觉生产自动化 v3.4.15  首版按原流程完整交付。收到反馈时先区分评价与修改指令，依照最新意见调整范围。仅在用户要求提升视觉效果时强化创意、信息层次与排版节奏。保留首版及已认可内容，不自动追加生成或切换模型。

## 0.4.0 模型与视觉稿

创意整稿优先 GPT image 2.6 Sunburst，局部编辑优先 Banana 3。经济型短视频建议 MiniMax H3 QF；复杂参考可选 HappyWan Standard 或 Seedance 2.6（仅 720p）。已指定模型不自动替换。

上传产品实拍图后，可以说：“请用视觉生产自动化做一套美国站商品视觉稿，只看首轮。先核对卖点和图位，确认后每个图位只生成一次，给我整套评审页。”

## 从公开 GitHub 仓库安装

需要支持插件的 Codex、Node.js 20 或更高版本及 npm。仓库可公开读取，不需要 GitHub 邀请或登录。首次安装可以请 Codex 代为执行：

```sh
codex plugin marketplace add https://github.com/GUGU183412/fly-ai-media-public.git --ref main
codex plugin add fly-ai-media-public@fly-ai-media-public
```

后续更新可对 Codex 说「帮我刷新 FLY AI media 公开版，并核对已安装版本」，或执行：

```sh
codex plugin marketplace upgrade fly-ai-media-public
codex plugin list --marketplace fly-ai-media-public
```

更新完成后在新聊天中使用。公开插件的安装权限不等于 FLY API、飞书或素材访问权限；首次使用直连通道需按提示配置自己的 FLY API Key 和素材目录。

## 从本地 ZIP 试装

需要支持插件的 Codex、Node.js 20 或更高版本及 npm。Windows 使用 x64，macOS 安装与机器匹配的 Apple 芯片（arm64）或 Intel（x64）版 Node.js。从解压目录（含 `.agents` 和 `plugins`）运行：

```sh
codex plugin marketplace add .
codex plugin add fly-ai-media-public@fly-ai-media-public
```

若已启用同名 Skill，请不要同时启用两个版本来处理同一任务。已有 FLY API Key 与素材目录可按账户复用。不在聊天里填写密钥，也不要把素材放进插件安装目录。
