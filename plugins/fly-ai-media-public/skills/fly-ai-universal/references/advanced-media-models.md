# 新模型的调用参数

只按插件当前 `capabilities list` 的契约提交，不照搬桌面工作台的字段名。图片、视频与声音参考均放在 `references`（含本地绝对 `path` 和 `mediaType`）；Index TTS2 声音克隆仍用一个 `voice`。

## Banana 3 / Seedream 5.5

- Banana 3 文生图用 `fly.image.generate`，普通参考编辑用 `fly.image.edit`。编辑的 `aspectRatio` 可省略或填 `original` 以沿用原图比例。`enableWebSearch` 和 `enableImageSearch` 默认关闭，仅在用户明确要求对应搜索时开启。
- Banana 3 矢量分层用 `fly.image.generate`，传 `banana3Mode: "svg-layering"`、提示词和可选参考图，每次一个 SVG。默认 `1:1`、`1K`、`thinkingLevel: "medium"`，可选 `minimal` / `high`，可提供 `systemPrompt`。不和图片预设或搜索开关混用。不把位图当成矢量文件交付。
- Seedream 5.5 必须提供 1–10 张参考图。通过 `aspectRatio` 与 `resolution` 控制尺寸，正方、横/竖屏、`4:3`、`3:4`、`3:2`、`2:3` 或 `original`；默认 `2K`。`seedream55.outputFormat` 可用 `png` / `jpeg`，`seedream55.background` 可用 `auto` / `transparent` / `opaque`，透明背景须选 PNG。

## HappyWan Standard

用 `fly.video.generate`；至少提供一个参考，`prompt` 可省略。`happyWan.taskType` 为 `reference`（默认）、`edit` 或 `extend`，后两项需要原视频。编辑固定自适应和智能时长；延长固定自适应。默认 5 秒、720p、有声、MP4；`duration` 2–45 秒整数或 `auto`。需要尾帧设 `happyWan.returnLastFrame: true`，容器选 `happyWan.outputFormat: "mp4"` 或 `"mov"`。两张参考图在此模式下保持独立，不作为首尾帧。

最多 50 张图、10 段视频、10 段音频，合计不超过 200 MB；单个上限分别 30/200/15 MB。视频和音频每段 2–45 秒，同类型合计不超过 45 秒；视频需 24–60 fps。需要使用参考视频或智能时长时，给用户预留费用和成片时长的不确定性，不承诺固定报价或时长。

## Seed Audio 1.5

用 `fly.audio.generate`，在 `prompt` 写语言、声音、情绪、停顿和台词。可以不带参考，或在 `references` 传一张图或最多六条 WAV/MP3，二者不混用。每条音频 2–30 秒、不超过 15 MB、合计不超过 180 秒；图片小于 10 MB，宽高各 300–6000 像素，宽高比 0.4–2.5。

`seedAudio` 默认 WAV、`sampleRate: "44100"`，语速、音量、音调均为 `0`。格式 `wav` / `mp3` / `pcm` / `ogg_opus`；采样率字符串 `8000` / `16000` / `24000` / `32000` / `44100` / `48000`，OGG Opus 固定 `48000`。`speechRate` 和 `loudnessRate` 为 −50 到 100 的整数，`pitchRate` 为 −12 到 12 的整数。需要直接试听优先 WAV 或 MP3；原始 PCM 用于下载或后期处理。逐字复用参考音色仍应使用 Index TTS2，不把描述式生成当作克隆。
