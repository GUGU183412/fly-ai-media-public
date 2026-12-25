# 脚本驱动成片编排：已选素材到本地视频交付

Use this reference only when the confirmed delivery_scope includes `assembled_master` and the request is to sequence approved images, video clips, audio, captions, or non-brand graphics under a supplied script, storyboard, shot list, or normalized task table. This is a shared finishing scope for both image-to-video routes and a valid standalone assembly-only job. It is not a third image-to-video generation route, and it is not required for a delivery consisting only of approved individual clips.

## Renderer and scope

Prefer an approved local HyperFrames installation for designed, repeatable assembly. HyperFrames is an Apache-2.0 HTML/CSS/media renderer with a Codex-compatible upstream skill package; it can locally preview and render deterministic MP4 files through Chrome and FFmpeg. Do not install it, publish a composition, or switch to its hosted rendering path without the user's approval.

The renderer is a delivery implementation detail. It does not choose content, create missing visuals, or grant rights to a source asset. If a different local renderer is already approved, record that choice in the timeline manifest and preserve the same approval and traceability rules.

Use this scope only after these facts are available:

- selected source assets or an explicit user-provided source mapping;
- a script, storyboard, shot order, or task table that defines the intended sequence;
- an exact output specification: pixel dimensions, frame rate, duration or duration policy, container/codec, audio strategy, platform, and safe area;
- approved handling for any crop, speed change, transition, color treatment, caption, music, or non-brand graphic; brand LOGOs, watermarks, and legal overlays follow the separate post-acceptance pilot in [branding-and-overlay.md](branding-and-overlay.md); and
- a named owner of the review decision.

An unknown source, missing transition decision, or incomplete audio permission blocks only its affected shot. Do not pad the video with invented media or silently reshape a source.

## Timeline manifest and approval state

Create a UTF-8 `TIMELINE-VNN.json` before rendering. Its authoritative copy belongs in the project's prompts-and-storyboards area; task results contain only render records and outputs, while a delivery snapshot carries a hash-identical copy. It must carry a stable `assembly_id`, `task_id`, `sequence_id`, `assembly_version`, frozen `source_mapping` (kind, path, version, and hash), source task, and its own status. For an assembly-only job, create immutable `ASSET-MAPPING-VNN.json` first with `origin: user_supplied`; no source-mapping field may be empty.

Use these explicit states: `draft` → `preview_authorized` → `edit_approved` → `rendered`; use `blocked` for an unresolved source or decision, and `superseded` when a later timeline replaces it. A `draft` cannot render. `preview_authorized` may create review material only. `edit_approved` permits the exact final render. Once a timeline has a run record, it is immutable: a content change creates `TIMELINE-V02` or later; only an identical-input technical rerender can retain its version and must create a new RUN-NN record.

The manifest has five logical groups:

1. `output_spec`: width, height, exact `fps`, `timebase`, `total_duration_frames`, container, codec, audio strategy, platform, and safe areas. Duration is derived from total frames and fps; a review preview may lower only resolution or bitrate by default.
2. `sources`: immutable `asset_id`, local path, SHA-256 or equivalent hash, media type, rights/approval state, relationship to the selected candidate or supplied asset, and `input_probe` (actual duration, fps/VFR status, streams, sample rate, rotation, pixel aspect ratio, alpha, and color information when applicable).
3. `tracks` and `asset_uses`: each use carries `asset_id`, track type (`video`, `image`, `audio`, `editorial_caption`, `graphic`, or `brand`), z-index, `start_frame`, `duration_frames`, source in/out frames when applicable, gain/fade/ducking for audio, editorial-caption timing/font/safe-area anchor when applicable, and explicit transition/overlay linkage. `brand` uses are prohibited in the unbranded creative master; delivery subtitles belong in the later overlay manifest.
4. `shots`: `shot_id`, sequence order, linked asset-use ids, review status, and a factual mapping back to the user script. A shot may have multiple layered asset uses.
5. `render_plan`: chosen renderer and version, composition source path, transition/audio/caption implementation, preview plan, quality checks, and final output filename.

Use the declared shot order, not lexicographic filenames. Every time value is frame-based. Validate that source in/out points are within the probe, no unapproved gaps or overlaps exist, transitions have explicit duration frames, and `total_duration_frames` agrees with the render plan. A source clip must retain its selected identity and hash. `fit: cover`, a crop rectangle, trimming, or a speed change must be explicitly present in the manifest; absent means do not apply it.

## Build and review loop

1. Freeze one source mapping. For generated routes, it is the selection index. For an assembly-only job, create `ASSET-MAPPING-VNN.json` with `origin: user_supplied`. Link each timeline asset use to a source asset and record its hash. If a batch selected video clips automatically, preserve the video_clip_selection_policy, evidence, confidence, threshold, and low-confidence block rule; do not assemble a low-confidence source.
2. Normalize the user script into ordered shots without changing meaning. Surface unspecified duration, audio, transition, or visual treatment decisions for approval.
3. Create the timeline manifest and a renderer composition from only the mapped sources. Treat the composition as a derived file, never the source of truth.
4. Run local renderer validation and produce a labeled full-duration review preview at reduced resolution or bitrate plus a poster-frame or shot board. Store a separate assembly-run record with renderer, composition, frozen selection index, and input hashes. A shortened preview is `PARTIAL / NOT FOR DELIVERY` and cannot approve the full sequence.
5. Ask for review of pacing, shot order, crops, transitions, subtitles, audio, safe areas, and non-brand graphics. A technically successful render is not final acceptance.
6. Before the final render, verify that every script-required shot is selected and not blocked. A missing required shot blocks the sequence final; only a `PARTIAL / NOT FOR DELIVERY` review output is allowed unless the user explicitly approves a revised script and total frame count. On approval, render the exact final specification, inspect it with an appropriate media probe, and update the source mapping or selection index with the approved assembly version, run id, output hash, timeline hash, and source-mapping hash.
7. Build a new immutable delivery snapshot. Keep the unbranded master, any approved branding derivative, the hash-identical timeline-manifest copy, assembly-run records, and review material traceable to one another.

For a quality or story issue, change only the affected manifest entries and increment the assembly version. If a frozen selection index, source hash, or timeline hash changes, mark every dependent preview, master, overlay pilot, and branded derivative `superseded / rebuild_required`. If the defect is in a generated image or video source, return to the route-specific rework mechanism rather than masking it in the edit. Never overwrite an earlier preview, master, or delivery snapshot.

## Required assembly-run record

Each preview and final render records:

- assembly id and version; timeline manifest path and hash; frozen source mapping kind, path, version, and hash; parent assembly version or null;
- source asset ids, paths, hashes, and input technical probes; selected-candidate or supplied-source provenance;
- renderer name, version, local runtime versions, composition or command path and hash;
- preview/final mode, exact requested output specification, output path and hash, start/end timestamps, and exit status;
- measured output dimensions, duration, frame rate, streams, codec/container, and audio presence;
- review status, reviewer decision/date, invalidation state, rework link when applicable, and final delivery snapshot id.

Do not place provider secrets, local credential paths, or unapproved personal data in this record.

## HyperFrames handoff

For an approved local HyperFrames environment, translate each timeline shot into a composition with explicit timing and tracks. Include local media paths, not remote temporary URLs. Use its local preview, lint/check, snapshot, and render capabilities where available; report the actual command/version used rather than assuming an upstream default.

HyperFrames supports hosted publishing and cloud rendering, but those are separate external actions. Default this workflow to local-only operation. If the user asks for a cloud run or a shareable hosted preview, first state the provider, destination, data upload scope, and expected cost or credential requirement.

## File and delivery rules

Use the naming rules in [naming-and-versioning.md](naming-and-versioning.md). The authoritative timeline manifest stays in prompts-and-storyboards; keep only render outputs and run records flat in task results, for example:

- `TASK-001_SEQUENCE-01_ASSEMBLY-V01_RUN-01_PREVIEW_960x540_24fps_30s.mp4`
- `TASK-001_SEQUENCE-01_ASSEMBLY-V01_RUN-01.json`
- `TASK-001_SEQUENCE-01_ASSEMBLY-V01_RUN-01_MASTER_FINAL_1920x1080_24fps_30s.mp4`

The names are examples only: use the approved actual specification. Do not create a renderer, model, machine, or rerun folder beneath the task results directory. Preserve the original source files and selected unbranded clips even when the user approves an assembled or branded master.
