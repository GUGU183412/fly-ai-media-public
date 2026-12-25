# 定向重做机制

Use this procedure when a result is unacceptable or a controlled alternative is requested.

## Required request fields

Every rework request needs a stable REWORK-NNN id, task id, scene id or shot id, exact model, parent candidate, defect codes, concise visible feedback, change strategy, candidate count, initiator, and status. `initiator` is `human_review` or `automatic_image_qc`; an automatic request also records its qc_run_id, failed criterion ids, criterion evidence, confidence, and the approved image-QC policy version.

Allowed strategies are reroll_same_prompt, prompt_revision, reference_revision, keyframe_regeneration, motion_prompt_revision, video_regeneration, model_switch, shot_plan_revision, and assembly_revision. Change only the variable needed to address the fault.

Use defect codes appropriate to the target:

- PRODUCT_MISMATCH: product color, material, mark, shape, or identity is wrong.
- COMPOSITION_MISMATCH: framing, scale, placement, or relationship is wrong.
- SCENE_MISMATCH: environment, occasion, props, or use case is wrong.
- STYLE_MISMATCH: lighting, realism, color grade, or commercial quality is wrong.
- STRUCTURE_ERROR: geometry, physics, anatomy, folds, or object interactions fail.
- TEMPORAL_INSTABILITY: flicker, morphing, popping, jumpy motion, or continuity failure.
- CAMERA_MISMATCH: angle, move, speed, or shot continuity is wrong.
- AUDIO_MISMATCH: voice, music, timing, sync, or subtitle behavior is wrong.
- TEXT_OR_OVERLAY: unwanted text, logo, watermark, border, or incorrect approved overlay.
- TECHNICAL_FAILURE: wrong dimensions, duration, frame rate, codec, missing audio, or corrupted export.
- VARIATION_REQUEST: direction is acceptable but another deliberate option is requested.

For still-image size or material defects, read [product-rework-prompt-revision.md](product-rework-prompt-revision.md) before revising the prompt. Diagnose the visible defect, distinguish reference roles, and convert it into specific relational or material constraints; preserve accepted attributes.

## Round rules

1. Allocate the next round for the exact task, scene or shot, model, and production stage.
2. Preserve parent RAW, FINAL, prompt or shot plan, keyframe relationship, and manifest.
3. If prompt or shot plan changes, create a new version and summarize the intended change in the rework record.
4. Save new candidates beside prior candidates in the flat generation-results directory.
5. Create an image comparison sheet or video comparison board that presents the parent beside each new candidate.

For storyboard_to_i2v, route the rework by fault type:

- Product, static composition, scene, or still-image quality fault: use keyframe_regeneration. Create a new generated_keyframe and mark only video candidates derived from that keyframe as needing downstream rebuild.
- Camera, motion, flicker, timing, or temporal fault: use motion_prompt_revision or video_regeneration. Reuse the exact approved selected_keyframe_asset_id; do not regenerate the static image.
- Storyboard sequence or narrative fault: use shot_plan_revision. Rebuild only the affected scene or shot chain, leaving unrelated selected shots unchanged.

For task_table_i2v, never replace a provided_video_source during a video rework unless the user explicitly provides or approves a new source. Motion defects normally rerun image-to-video only.

Generation returns ready_for_review. On review, select the new candidate, keep the parent, request another rework, or block the target for clarification.

One rework produces one candidate unless the user specifies otherwise. For human-review rework and every non-image target, after two consecutive paid rework rounds for the same target without acceptance, pause and request renewed approval with a proposed change. Do not loop until success automatically.

## Pre-approved image auto-QC retry

An `automatic_image_qc` rework is allowed only for a still-image task or static `generated_keyframe` stage with an approved image-QC policy. Its policy must specify candidates per round, target eligible-candidate count, maximum total generation rounds (including the original round), exact review criteria/references, and a stop rule. Count rounds per task, scene, static stage, and model or model-test row; preserve passing candidates and retry only the unit that remains short of its target.

An unavailable, overloaded, rate-limited, or timed-out QC service is not evidence of an image defect. Record it as a QC infrastructure attempt and follow the resumable capacity procedure in [image-production.md](image-production.md). Do not create `REWORK-NNN`, consume a generation round, or rerun FLY AI until an actual completed QC result identifies an eligible defect under the approved criteria.

The default cap is three total rounds (initial plus two automatic reruns). A higher cap requires explicit task-package approval with its maximum candidate/cost exposure. The automatic retry strategy is `reroll_same_prompt`: retain the same approved prompt version, references, model, and output specification. A prompt, reference, model, or specification revision is a human decision and a new versioned rework, never an AI-side repair.

Stop the automatic loop and set `needs_human_review` when the eligible target is met, the approved cap is reached, any blocker is `unverifiable` or below the approved confidence threshold, source evidence is missing, or the QC result indicates that a creative change is needed. Do not rerun an unverifiable criterion until success. `auto_eligible` is a quality-gate result, not a final delivery selection or branding authorization.

## Assembly invalidation and revision

Use assembly_revision only for a confirmed edit problem: shot order, timing, explicit crop/speed, transition, audio/caption timing, non-brand graphic, or renderer plan. Do not use it to hide a defective generated source; return that source to its image or video rework stage instead.

When a selected keyframe or video candidate changes, a source hash changes, or a timeline manifest changes, mark every dependent preview, master, overlay pilot, and branded derivative `superseded` and `rebuild_required`. Preserve them for audit, but exclude them from a new delivery snapshot. Freeze a new source mapping (the selection index for generated routes or `ASSET-MAPPING-VNN` for user-supplied assembly), create a new immutable `TIMELINE-VNN` for content changes, and render a new full-duration review preview before producing a final master.

An identical-input technical rerender is not a new assembly version: retain `ASSEMBLY-VNN`, create a new RUN-NN record, and document the technical reason. Assembly revision is not a paid model-generation loop, but it still requires a scoped change record and a new visual review.

## Promotion and delivery

The selection index is the sole source of truth for delivery. A rework can supersede a selected candidate but cannot delete it. Build a new DELIVERY-NNN_YYYYMMDD_DESCRIPTION snapshot when selection changes; never insert replacement files into an earlier snapshot.
