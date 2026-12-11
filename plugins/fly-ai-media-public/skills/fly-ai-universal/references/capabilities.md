# Capability discovery

Run `capabilities list` and use only returned capabilities. Explain models,
parameters, defaults and references when asked what FLY AI can do.
Use the local catalog and validation for errors; do not search external docs.

## Images

`fly.image.generate` creates images; `fly.image.edit` edits references.
Most models support `1K, 2K, 4K`; generation counts are `1, 2, 4, 6` for ordinary images.
The CLI keeps Banana 2, one image, 2K as the existing generic default. For a new delegated everyday edit, explicitly recommend Banana 3 when it fits; preserve existing approved Banana 2 projects.

| Model | Use and limits |
|---|---|
| Banana 2 | Balanced default; up to 6 references |
| Banana 2.1 | Text-to-image or reference editing; up to 14 images, 10 MB per image, and 20000 prompt characters |
| Banana 3 | Generation/editing, 1K/2K/4K/8K, up to 14 references at 15 MB each; optional search or a separate SVG layering mode |
| Seedream 5.5 | Reference-based editing only; 1–10 images at up to 30 MB each; 1K/1.5K/2K/4K, optional PNG transparency |
| Banana pro | Commercial visuals, complex compositions; up to 6 references |
| Flare | New 2.5 generation/editing; up to 10 references, 50 MB per image, 20000 prompt characters |
| Sunburst | New 2.5 generation/editing; up to 10 references, 50 MB per image, 20000 prompt characters |
| G-2.0 | Legacy compatibility only; do not recommend for new work |

Banana 2 and Banana 2.1 ratios: `1:1, 16:9, 9:16, 4:3, 3:4, 3:2, 2:3, 5:4, 4:5, 21:9, 1:4, 4:1, 1:8, 8:1`.
Banana pro uses that set without `1:4, 4:1, 1:8, 8:1`.
Flare, Sunburst and G-2.0: `1:1, 2:3, 3:2, 4:5, 5:4, 4:3, 3:4, 16:9, 9:16, 21:9, 9:21, 2:1, 1:2, 3:1, 1:3`.

`fly.image.presets` lists 17 creative presets locally. Read [presets and music](presets-and-music.md) for selecting and applying one.
For the new model-specific switches, see [advanced media models](advanced-media-models.md).

## Image operations

- `fly.image.cutout`: remove background from a source image.
- `fly.image.upscale`: restore/upscale a source image.
- `fly.image.erase`: source plus mask, or a transparent PNG composite.
- `fly.image.outpaint`: source plus containing canvas, or a composite.
- `fly.image.decompose`: source, optional prompt (2000 characters maximum),
  `resolution: auto/1k/1.5k/2k` (default 1k),
  `outputFormat: jpeg/png` (default jpeg). Deliver the base image and all
  transparent layers; their number varies.

## Videos

`fly.video.generate` creates one video per task.

| Model | Resolution | Integer duration | Modes |
|---|---|---|---|
| MiniMax H3 | 768P (default), 2K | 5–15 seconds | Text, first/last frames, multimodal |
| MiniMax H3 QF | 480p, 720p (default), 1080p | 5–15 seconds | Text, one image, first/last images |
| Seedance 2.0 Mini | 480p, 720p (default), 1080p | 4–15 seconds | Text, first/last frames, multimodal |
| Seedance 2.0 | 480p, 720p (default), 1080p | 4–15 seconds | Text, first/last frames, multimodal |
| HappyWan Standard | 480p, 720p (default), 1080p | 2–45 seconds or `auto` | Reference-based generation, source video edit or extension |

MiniMax H3 is the default video model: 768P, 5 seconds. Seedance 2.0 Mini
remains the economical Seedance recommendation. Avoid fixed price or speed
rankings without measured evidence.

H3 and Seedance ratios: `adaptive, 16:9, 4:3, 1:1, 3:4, 9:16, 21:9`.
H3 text-only adaptive becomes 16:9; frame video inherits the image ratio.
Never submit unsupported ratios such as 4:5.

For H3 and Seedance, zero images selects text, 1–2 images selects frames,
and more images or any video/audio selects multimodal. Limits: 9 images,
3 videos, 3 audio references. H3 additionally requires images under 30 MB,
videos under 50 MB, audio under 15 MB; audio/video references must be
2–15 seconds. H3 prompts allow 20480 characters.

QF uses `qfVideoMode: text-to-video/image-to-video/first-last-frame`, requiring
exactly 0/1/2 images. Omitted mode follows image count. Image modes require
adaptive ratio. Text ratios: `1:1, 2:3, 3:2, 3:4, 4:3, 9:16, 16:9, 21:9`
(default 16:9). QF rejects video/audio references.

Seedance exposes `generateAudio: true/false`, default true.
H3 and H3 QF do not expose an audio toggle; omit that field. HappyWan uses its own `happyWan` options and supports a returned last frame.

## Voices

`fly.audio.clone` uses Index TTS2 for exact `text` and one audio `voice` (the old `QF Audio Clone` name is still accepted).
Recommend 10–30 seconds of clear single-speaker speech; client guidance
requires at least 5 seconds.

`fly.audio.generate` uses Seed Audio 1.5 for language, prosody and speaker instructions in `prompt`, with optional audio references or one image. It is not a substitute for exact voice cloning. See [input and output controls](advanced-media-models.md).

## Music

`fly.music.generate` is separate from voice cloning. Suno V5.5 accepts a title (80 characters), lyrics (5000) and style tags (1000), no source audio. One task can return several playable tracks. Use the [music workflow](presets-and-music.md) for one-sentence ideas and downloads.

## References and batches

References contain one absolute local `path` or base64 `dataUrl`,
plus `mediaType: image/video/audio`. Prefer paths. Save generated and prepared
media in the user's selected directory.

Use `batch run` for independent jobs, including five distinct prompts or
mixed image/video/voice requests. Batch concurrency is 15 active jobs.
For a strict remote ceiling use count 1 per image batch job.
Poll saved task IDs; report completion only when files exist.
Removed capabilities are unavailable; do not submit old request formats.
