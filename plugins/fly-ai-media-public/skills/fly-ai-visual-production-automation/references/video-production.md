# 视频生产流程：两条正式链路与可选成片编排

Use one declared route for every image-to-video task. The route describes how the image-to-video source is obtained; it is more important than the provider's individual feature names.

- task_table_i2v: the user has already supplied the source image and the motion or camera prompt. The system executes each mapped task-table row as an independent image-to-video job; row order and row count do not imply a combined video.
- storyboard_to_i2v: the user supplies a storyboard script and, when needed, approved product or asset references. The system creates static storyboard-image candidates for each shot, selects one generated image, then uses it with the shot motion prompt to create image-to-video clips.

Do not use generic text-to-video, first/last-frame, or video-to-video labels as top-level production routes. They are optional provider-specific configurations only when the user explicitly requests them and the model supports them.

Within `storyboard_to_i2v`, do not assume one generated keyframe is sufficient. Before endpoint-image production, follow [video-shot-reasoning.md](video-shot-reasoning.md) to convert the script into action states, choose a shot control mode, select the more constrained anchor frame, plan a 5- or 6-second default action window, and map the smallest approved reference set. First/last-frame remains a provider configuration inside this route.

An assembly-only request is not a third image-to-video route. It starts with user-supplied or previously selected approved clips, stills, audio, captions, and non-brand graphics, then places them under an approved script or shot order. Read [scripted-video-assembly.md](scripted-video-assembly.md) for that shared finishing scope.

## Common preflight

For every video task, confirm goal, platform, exact pixel dimensions, aspect ratio, duration, frame rate, sound strategy, subtitle requirement, container, safe areas, required product identity, delivery formats, and delivery_scope. Resolve duration and output specification per shot rather than inheriting one batch-wide value. A ratio such as 9:16 is not enough to start a paid run.

FLY API is the default video backend. Follow [execution and recovery](environment-setup.md) to discover and filter `fly.video.generate` choices by input route, reference type/count, exact duration, resolution, aspect ratio and audio. An absent or incompatible model is not exposed in this CLI; do not silently replace it. Use fly.motion.clone separately for H3 QF motion transfer with approved inputs.

For `storyboard_to_i2v`, confirm models by stage: the static keyframe-image stage follows the approved image-provider policy (propose Codex native plus FLY AI (GPT image 2.6 Sunburst for creative visuals, Banana 3 for faithful edits) comparison unless the user specifies a model), and the image-to-video stage uses the separately approved compatible FLY video model. A single approval may cover the full stage mapping only when both model choices and their specifications are shown explicitly.

Create TASK-NNN, SCENE-NN, and SHOT-NN records. A single clip still has SHOT-01. At minimum, each shot records sequence order, intended duration, static scene facts, product or subject identity, camera and motion intent, continuity requirement, audio intent, and visible restrictions.

Before paid production, show the approved provider, live capability snapshot, route, input-source mapping, models by stage, candidate count, the per-shot parameter plan, prompt or script versions, round, and delivery_scope. In a full-automation batch, this single approval also states the keyframe candidate and automatic-selection policy for storyboard_to_i2v. If clips will be selected automatically before assembly, it also states the video_clip_selection_policy, score evidence, confidence threshold, and low-confidence blocking rule.

## MiniMax H3 prompt input and submission

For MiniMax H3-family models, submit the user's supplied or already approved prompt unchanged. Remove automatic H3 optimization, translation and template conversion from the production flow. Do not fetch a prompt-writing guide or expand the prompt merely because H3 was selected. If no prompt exists, prepare one from the task for normal approval. Continue validating model, source mapping, duration, resolution and audio using the installed FLY API model contract; if an actual API constraint prevents submission, report the concrete constraint rather than silently rewriting the text.

## Per-shot duration and resolution planning

Create one submission row per shot before generating any video. The row must show:

- target clip duration from the task table or approved shot plan;
- optional editing handles, which default to zero and may be added only for an approved assembly need;
- exact provider-request duration;
- duration overage and the reason for it;
- delivery width, height, and aspect ratio;
- provider aspect-ratio value, resolution token, and expected output pixels when the live registry or a verified probe provides them;
- model, reference mode, audio setting, candidate count, round, and estimated cost when available.

Apply these duration rules in order:

1. When the target duration is one of the selected model's live-supported values, set the request duration to that exact value. A 5-second shot must be submitted as `duration: 5` when 5 is supported; never send 10 merely because a template, catalog, or earlier batch used 10.
2. Never omit a known duration from the FLY request JSON. Batch jobs keep their own shot-level duration; do not promote one row's value to a batch-wide default.
3. When the exact duration is unsupported, prefer another approved compatible model that supports it. Otherwise propose the smallest supported duration greater than or equal to target duration plus approved handles. Disclose the excess seconds, trim plan, candidate multiplier, and cost exposure before approval.
4. If target duration is shorter than the model minimum, approval must cover the minimum-length generation and deterministic trim. If target duration exceeds the model maximum, split or redesign the shot, or choose another model; do not silently truncate it.
5. Fractional target durations use the smallest supported value that fully covers the target, followed by an approved deterministic trim. Do not round down.
6. Rework inherits the approved shot-level duration and resolution. Changing either creates a new parameter-plan version and requires approval.

Choose resolution after duration compatibility, reference-mode compatibility, and aspect ratio are known. Use the lowest live-supported resolution that actually meets the approved delivery requirement unless the user explicitly prioritizes higher-quality source material for downscaling or reframing. Do not request 1080p for a 720p deliverable merely because 1080p is available. When only a resolution tier such as `720p` is exposed, keep both the provider token and the delivery pixels; do not pretend the token itself proves exact dimensions. If their mapping cannot be established from the live registry, installed catalog, or a verified probe, mark expected pixels unresolved and require a small test or user decision.

Immediately before submission, compare the final request JSON with the approved row. Block submission when model, duration, resolution, aspect ratio, audio, references, candidate count, or prompt version differs. For a multi-shot batch, also show total requested generation seconds and total unavoidable excess seconds across all candidates and approved rounds. After download, technically probe actual duration and dimensions; record deviations instead of silently trimming or scaling them.

## Delivery scope

Record exactly one video delivery_scope before production or final rendering:

- `approved_video_assets`: deliver one or more individually selected, approved video clips. This is a complete final delivery and does not require a timeline or assembled master.
- `assembled_master`: deliver an edited full video. It requires a selected-source mapping and versioned timeline manifest.
- `both`: deliver the selected individual clips and an assembled master. Preserve and deliver both as separately traceable artifacts.

Do not turn a clip-only task into a master-video task merely because its task table has multiple rows. Conversely, do not treat a rendered master as a replacement for the selected source clips when the scope is `both`.

For `task_table_i2v`, propose `approved_video_assets` as the delivery scope unless the user explicitly asks to edit the generated clips into a master or to deliver both. The task package must expose that proposal for approval; it must not infer an assembly merely from multiple source images, rows, or row order.

## Assembly-only video jobs

Use this scope when the user asks to assemble existing or already accepted material under a supplied script, storyboard, shot order, or task table, without requesting new image-to-video generation. Its delivery_scope must include `assembled_master`. Do not fabricate a route merely to satisfy the task model.

The preflight requires an ordered asset mapping, exact output specification, source in/out and intended timeline duration where applicable, any text/audio/overlay treatment, and a review plan. Store these facts in a versioned timeline manifest, authorize its review preview, then follow [scripted-video-assembly.md](scripted-video-assembly.md). If the requested assembly exposes a missing scene, source asset, audio right, or timing decision, flag only that affected shot rather than inventing a substitute.

## Route A: task-table direct image-to-video

### Entry criteria

Use this route only when the task row already identifies:

- one provided_video_source approved for direct image-to-video;
- one motion prompt or camera-motion instruction;
- required output specification; and
- the target clip, model, candidate count, and round.

The supplied source image can be a prepared scene image, product image, or other approved composition. It is distinct from a product_reference used merely to identify a product.

### Execution

1. Normalize each row into one task and shot record. Each row becomes one independent image-to-video job and one potential final clip. Map the provided_video_source and the original user motion instruction exactly to that shot; do not merge, concatenate, or otherwise sequence rows.
2. Verify source-image dimensions, ownership, visible product identity, and model compatibility. Do not generate a new image, substitute an image, crop the source, or turn a scene example into a source image.
3. Convert the supplied motion instruction into a clean provider-compatible motion prompt without changing its meaning. Preserve both the source-motion file and hash and the model-motion prompt version; record any semantic expansion separately and seek approval before using it.
4. Submit the approved source image, motion prompt, and that shot's explicit duration, resolution, aspect ratio, audio setting, and model to the image-to-video model. Do not allow a batch default to replace the shot row.
5. Save RAW video and its manifest immediately, then inspect motion, camera path, temporal stability, duration, frame rate, audio, and technical output. Deliver one selected clip per accepted row when the scope is `approved_video_assets`; do not create a timeline or combined master.

The visible still-image composition is controlled by the user's source image. Rework a motion, timing, flicker, or camera issue by retaining that exact source and rerunning only the image-to-video stage. A new source image needs explicit user approval.

## Route B: storyboard script to automated image-to-video

### Entry criteria

Use this route when the user provides a storyboard script, shot list, narrative, or scene sequence and expects the system to create the source images used for video. The task may include product references, scene examples, layout direction, brand assets, and sound direction, but it does not need prebuilt image-to-video source images.

### Reference-image roles

For each storyboard shot, explicitly map the reference assets before static-image generation:

- `product_reference` or another approved asset image preserves product or subject identity during static storyboard-image generation. Upload it to the image model only when the approved mapping says it is a model input.
- A scene or layout example normally informs prompt reasoning and composition analysis. Do not automatically upload it as an image-model input or use it as the image-to-video source unless the user explicitly maps and approves it for that role.
- `generated_keyframe` means the selected generated static storyboard image for a shot. It is not a frame extracted from video. Only this selected static image becomes the image-to-video source in Route B.

When a shot needs product or subject continuity, its task record must name the approved reference asset ids and hashes used for its static storyboard-image generation. If no reference image is needed, record that fact rather than implying an input asset.

### Stage 1: script to shot plan

Split the script into SCENE-NN and SHOT-NN. For each shot, establish:

- story purpose and sequence order;
- intended duration and transition dependency;
- product or subject identity that must survive both stages;
- static scene, setting, composition, lighting, and continuity requirements;
- action, camera movement, speed, and temporal progression;
- restrictions such as no text, no extra objects, no hands, or no morphing;
- audio or dialogue intent; and
- whether the shot inherits visual continuity from a previous generated keyframe.

The shot board is the source of truth for order and continuity. Do not rely on filename ordering to assemble a video.

For every shot, create `motion_reasoning` and select exactly one `shot_control_mode` using [video-shot-reasoning.md](video-shot-reasoning.md). A stable shot with camera or ambient motion may use `single_frame_i2v`. A controlled visible A → B state change may use `first_last_frame`. More than one main action requires `multi_keyframe_or_split`; incompatible work uses `blocked_or_redesign`.

Under the default timing policy choose 5 seconds for one limited action or 6 seconds for material/contact response and a proof hold. A different script duration remains an explicit approved exception. Never inflate a supported 5- or 6-second action plan to 10 seconds.

### Stage 2: generate static storyboard-image candidates

Create the linked static storyboard-image task or tasks required by the selected control mode. Use the approved product/identity mapping together with a prompt describing only static visual requirements: product identity, environment, composition, lighting, styling, continuity, and the endpoint's visible state. Do not put camera moves, temporal progression, or motion-only instructions in this prompt.

For `first_last_frame`, compare both endpoints' product/contact/proof constraints. Generate and approve the more constrained endpoint first as `anchor_frame_role`, then derive the other endpoint by `forward_derivation`, `reverse_derivation`, or `independent_with_shared_anchors`. The default derived-frame reference set is the approved anchor, necessary original product references, and only the missing person/environment continuity references. Scene examples remain analysis-only unless approved as model inputs.

Save every result as a static storyboard-image candidate with its own image-stage manifest. The selected candidate receives the technical role name `generated_keyframe`; this naming preserves its parent-child relationship to the resulting video, but does not mean the system selected a video frame.

For a fully automated batch, run the approved number of image candidates per shot and apply the pre-approved selection policy. An automatic selection must keep its alternatives and quality evidence. If product identity, static composition, or neighboring-shot continuity cannot be verified confidently, mark that shot blocked for review instead of silently using a weak keyframe.

### Stage 3: selected static storyboard image to image-to-video

After the control-mode source frame or frames are selected, register their exact roles and hashes. For `single_frame_i2v`, one selected `generated_keyframe` is the source. For `first_last_frame`, both selected endpoints and their upload order are sources. Create a separate motion prompt containing the A → B action, camera movement, speed, approved 5/6-second beats or explicit exception, temporal progression, and exclusions. The motion prompt must not try to redesign either static endpoint.

Before submission, require `endpoint_consistency_review.status: compatible` for first/last-frame work and require `live_model_mode_compatibility.status: supported` from the current Manifest. A generic `referenceImages` field cannot establish first/last-frame support. Run `scripts/validate_video_shot_plan.cjs` against the structured plan; any returned error blocks the paid call.

Submit the selected source frame(s), the motion prompt, and the approved shot-level specification, including explicit duration, resolution, aspect ratio, audio setting, and model/mode. Persist the relationship from the video candidate back to every selected endpoint, including exact file and hash. Record dependent video candidate ids through endpoint-specific dependencies after each successful submission.

### Stage 4: inspect, select, and optionally hand off to assembly

Inspect keyframes for product identity, static composition, scene match, visual quality, and cross-shot continuity. Inspect video clips for temporal stability, motion and camera compliance, identity persistence, duration, frame rate, audio, unwanted text, and technical quality.

Create two review assets:

- a static storyboard-image board showing each selected source in script order; and
- a video review board with labeled poster frames, paths or links to playable previews, and same-time comparisons when models are tested.

For every selected-clip delivery, freeze a selection index that maps every delivered SHOT-NN to one approved video candidate. If the batch used automatic clip selection, preserve the policy, evidence, confidence, and threshold decision for every chosen clip. A low-confidence shot blocks that clip's delivery review and, when the scope includes `assembled_master`, blocks the final master instead of being silently assembled.

Only when delivery_scope includes `assembled_master`, assemble a master from selected SHOT-NN clips in the approved shot order. The approved timeline manifest records transitions, crops, speed changes, color work, audio, editorial captions, non-brand graphics, and export settings; use [scripted-video-assembly.md](scripted-video-assembly.md) for its format, local renderer rules, preview, and final inspection.

## Route-specific rework

For task_table_i2v:

- motion, camera, temporal, or technical fault: keep the same provided_video_source and rerun image-to-video;
- source-image fault: stop and obtain an approved replacement source before rerunning.

For storyboard_to_i2v:

- product, static composition, scene, endpoint-state, or still-image-quality fault: regenerate only the affected source frame, repeat endpoint consistency review when applicable, and mark only its dependent video candidates `rebuild_required`;
- motion, camera, flicker, timing, or temporal fault: keep the approved source frame(s) and rerun only image-to-video;
- multiple-action or physically implausible endpoint path: split/redesign the shot instead of repeatedly rerolling the same invalid plan;
- narrative, transition, or shot-order fault: revise only the affected shot plan and its dependent assets.

After two consecutive paid rework rounds for the same stage and target, pause for renewed approval. Preserve all keyframes, video candidates, manifests, and parent-child relationships.

## Shared finishing

Both routes converge at review and a selection index. Then follow the confirmed delivery_scope: deliver selected clips directly, create an optional scripted assembly, or deliver both. Apply an optional branding pilot and final quality inspection only to the deliverables in scope, then create immutable delivery snapshots. Keep provided source images, generated keyframes, unbranded selected clips, assembly derivatives, and final branded derivatives separately and traceably.
