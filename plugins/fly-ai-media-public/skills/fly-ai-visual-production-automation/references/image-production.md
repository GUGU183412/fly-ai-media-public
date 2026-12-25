# 图片生产流程

Use this reference for product images, scene imagery, banners, listing images, and other still-image deliverables.

## Plan

First apply [task-recognition-and-production-routing.md](task-recognition-and-production-routing.md). For `template_asset_adaptation`, choose `single_scene` or `layered_composition` based on actual structure. For `visual_concept_design`, use `full_visual_draft` and [visual-concept-generation.md](visual-concept-generation.md): generate complete layouts and text with the image models under one shared brand style brief, then add LOGOs afterward. Do not split a concept draft into layers merely because its layout is complex. In layered template work, the scene is an independent logical asset layer; simple overlay edits do not require regenerating an accepted scene.

For `routine_visual_operation`, use `standard_operation`: map inputs to requested edits and output variants, apply the appropriate available tool under its usage constraints, then review and correct only affected items. Use the existing model approval rules when generation is needed; do not force scene decomposition or a concept-design brief on routine edits.

For generation tasks, normalize each task into scenes and confirm the exact output specification per scene. Build one master prompt from product facts, scene requirements, and any useful scene or layout examples. Preserve a supplied prompt as source material; do not submit it unchanged.

The model prompt must describe the required product identity, environment, composition, lighting, commercial realism, and exclusions in a single clean paragraph. Keep review notes, source references, version labels, and Markdown outside the submitted prompt.

For template/product-asset generation, upload only approved white-background product references to FLY AI unless composition matching is requested. For visual-concept generation, analyze the competitor or own-brand style references and use them as model inputs when that use is covered by the approved reference mapping. Record which references are for product identity versus visual style; do not silently omit approved style inputs or upload unapproved material.

## Approval gate

First-round single-pass evaluations override all comparison and candidate rules below. Read consumer-needs-and-prompts.md before product drafts. The ordinary image-generation plan is a side-by-side comparison of Codex native image generation and FLY AI (GPT image 2.6 Sunburst for creative visuals, Banana 3 for faithful edits). This also applies to a static generated-keyframe stage; it does not select or authorize a video model. If the user explicitly names one model or a different model set, use that choice instead of adding the default pair.

Before proposing the plan, verify that the Codex native image tool is available and use the same-plugin fly-ai-universal CLI for FLY API `capabilities list` and [execution route](environment-setup.md) to resolve the chosen FLY model identifier and supported inputs. Codex native generation is a separate capability, not a FLY model enum value. Use its available image tool directly; do not route the Codex comparison leg through FLY AI. A default model name is a preference, not evidence of current availability. If either leg is unavailable or incompatible, disclose the exact limitation and obtain approval for a revised plan; do not silently run only one leg or substitute another model.

At the start, present the pair as the recommended plan and request approval together with the task scope, reference mapping, candidate count per model, output specification, prompt version, and generation rounds. State the total candidate count across both legs. The user need not choose from the entire FLY model catalog when accepting this default; present alternatives when requested or needed for compatibility. Approval remains valid within the recorded scope, so do not repeat the same model-approval question for every image. A new scope, model change, or additional round beyond that approval requires the applicable authorization. An explicit model choice already resolves model selection; only unresolved production details need confirmation.

Before generating, show or record the task-to-reference mapping, chosen models, candidate count, exact pixel dimensions, prompt version, input images that will be uploaded, and round. Start provider jobs only after this plan is approved, reusing existing approval when it already covers the same scope.

For every image scene and model run, keep these three quantities separate: `candidates_per_round` (how many images each provider round creates), `max_total_generation_rounds` (the initial round plus any allowed automatic reruns), and `target_eligible_candidate_count` (how many images must meet the quality gate). Show the upper candidate count before approval: candidates per round × maximum total rounds × active model-test rows. A round limit is scoped to the exact task, scene, static-image stage, and model or model-test row; one target cannot consume another target's allowance.

When comparing models, hold task mapping, approved reference content, creative prompt, target output specification, and candidate count constant. Record provider-specific parameter translation and any native-output limitation; obtain approval for material comparison differences instead of claiming identical support. Present paired candidates with task, model, round, and candidate labels. Both results are ready for review, not automatically selected. This default comparison does not change the existing targeted-rework or bounded auto-QC rules.

## Lightweight human review

Use chat review for one or two images; use a reusable local review page only when batch size, model comparisons, or versions make identification cumbersome. Reuse the page rather than rebuilding a review application each round. Bind every decision to the task, production batch/round, candidate, file and hash. `pending` means genuinely not yet resolved and is not rejection. The gallery exposes only 勾选 (toggle, multiple passes allowed), 重做, and 不通过. Display pending as a labeled status indicator, never an action button. Within the same task and production batch, one or more passes are adopted immediately; automatically mark undecided siblings not_selected with decision_origin=auto_selection. Removing the last pass restores only auto_selection siblings to pending. Preserve explicit rework, rejected, and older manual non-selection decisions. No group-finalization button or confirmation is required. Only rework requests modification; rejected and not_selected never trigger regeneration. Keep other tasks and rounds independent.

When a local save bridge is available, persist clicks and notes to one fixed internal review file, show an explicit saved/error indicator, and keep browser drafts on failure. No continuous AI monitoring is needed. On the user's “评审完毕”, read that file once, validate its snapshot and asset hashes, and process only the stated decisions. Reuse existing production/rework authorization within scope; the review alone does not authorize unlimited generation. Missing rework notes or ambiguous conflicting decisions block only the affected item. Export is an optional backup, not a required handoff. If direct access or saving is unavailable, disclose it and use chat or export rather than pretending to have read the review.

Use [review-runtime.md](review-runtime.md) for the reusable gallery, actual AI QC result import, and atomic cross-conversation work claims. Review ownership follows project and task identity, not the number of conversations. Keep human decisions and AI recommendations separate.

## Configurable image review and automatic quality loop

Before a paid image task begins, ask the user to confirm one of these review modes:

- `human_only`: generate the approved round, prepare the contact sheet and records, then wait for human review. Any rework follows the normal targeted-rework approval process.
- `auto_qc_then_human`: after each image round, an AI checks the agreed criteria and may rerun only the affected static-image target within the pre-approved cap. Candidates that pass become `auto_eligible`; the user still makes the final selection unless a separate selection policy is explicitly approved.

`auto_qc_then_human` applies only to still-image deliverables and the static `generated_keyframe` stage. It never evaluates or retries image-to-video results, video clips, assembled masters, or logo/watermark pilots.

An auto-QC authorization must record all of the following before the first provider call:

- `candidates_per_round`, `target_eligible_candidate_count`, and `max_total_generation_rounds`, explicitly stating that the total includes the initial round;
- the task/scene/static-stage/model scope, selected references and their hashes where practical, output specification, and the already approved generation prompt version;
- `acceptance_criteria` supplied by the user, each with a stable id, requirement, severity (`blocker` or `advisory`), relevant reference assets, verification method, pass condition, and `unverifiable_handling`;
- the QC model or method, QC prompt/version, confidence threshold, and the retry rule; and
- the QC execution policy: independent review unit or small approved chunk size, maximum capacity-retry attempts, bounded backoff or provider `Retry-After` handling, and any pre-approved fallback QC model or human-review fallback; and
- whether automatic selection is authorized. Default: it is not; auto-QC only controls retry and produces a review recommendation.

The safe default is three total rounds: one initial round plus at most two automatic rerun rounds. A larger total must be explicitly approved in the task package together with its maximum candidate/cost exposure. There is never an open-ended automatic loop.

For `auto_qc_then_human`, execute this loop:

1. Generate the approved candidate count and save every RAW result and manifest.
2. Run technical checks, then send the candidate, approved product/asset references, task facts, technical inspection, and the user’s acceptance criteria to the QC AI. Keep this QC instruction and its version separate from the image-generation prompt.
3. Record every criterion as `pass`, `fail`, or `unverifiable`, with confidence and concise visual evidence. A failed `blocker` makes that candidate ineligible. An advisory result is recorded but does not block unless the user says so.
4. Keep all `auto_eligible` candidates. If the target eligible count is not met and every unresolved result is a confidently judged failure, rerun only that affected image target with the same approved prompt, references, model, and output specification.
5. Run the same QC again on the new candidates. Stop automatic reruns when the target eligible count is met, the approved total-round cap is reached, a blocker is `unverifiable` or low confidence, reference evidence is missing, or fixing the problem would require a prompt/reference/model/specification change. Mark those cases `needs_human_review` and present the contact sheet and QC record.

Output-pixel dimensions can be verified technically. Product visual scale/proportion, material detail, color, and style can be compared visually against adequate reference assets. A real physical dimension cannot be reliably inferred from an unscaled image: without a supplied scale, dimension drawing, or verifiable reference, mark it `unverifiable` rather than passing it. Likewise, insufficient, occluded, or low-resolution material/style evidence must go to human review.

## QC capacity and resumable review

Review candidates as independently checkpointed units. The normal unit is one candidate plus only the references and task facts needed to judge it; use a small multi-candidate chunk only when the reviewer supports it and cross-image context is necessary. Do not send an entire large production batch merely for convenience. A contact sheet is for human review and comparison, not a substitute for candidate-level QC evidence.

Classify an explicit response such as `Selected model is at capacity`, rate limiting, timeout, or temporary service unavailability as a review-infrastructure event. It is not a content judgment and must not create `pass`, `fail`, `unverifiable`, `auto_failed`, or a rework request. It does not consume an image-generation round. Preserve the generated files, completed technical checks, successful QC records, and exact pending queue.

For a capacity event:

1. Write an immutable QC-attempt record with `capacity_deferred`, the reviewer/model, candidate or chunk ids, error code/message, attempt number, timestamps, and `Retry-After` when supplied. Do not claim that every pending asset is valid merely because some earlier assets decoded successfully; local technical checks establish accessibility only for the files actually checked.
2. Retry only the same pending review unit. Honor `Retry-After`; otherwise use the approved bounded backoff. The safe default is at most three capacity retries per unit with waits of approximately 15, 30, and 60 seconds, with no single blocking wait longer than 60 seconds.
3. If capacity returns, resume from the first unchecked candidate. Never repeat completed reviews, regenerate images, re-extract an archive, or resubmit a paid generation job solely because review capacity was unavailable.
4. After the retry cap, use a different QC model only when that fallback model and its cost/behavior were approved in the QC policy. Record the actual reviewer for every result; do not merge judgments as if they came from one model.
5. Without an approved fallback, set pending candidates to `qc_pending_capacity`, produce the review board and progress summary, and ask the user to resume later, approve a named fallback reviewer, or switch the pending items to human review. Do not mark them `auto_eligible`, start automatic rework, select them for delivery, or continue into dependent image-to-video work.

If a service rejects the whole request because the payload is too large rather than because the model is busy, reduce only the QC review-unit size and resume the same queue. Changing the generation prompt, references, model, output specification, or produced image files is unrelated and remains unauthorized.

## Output, review, and delivery

Save every provider result as RAW, then create FINAL only when an approved resize, crop, export, or overlay operation is required. Do not crop, stretch, or silently recompress a result.

Use a flat generation-results directory and a descriptive filename. Produce a labeled contact sheet from FINAL images only, with no more than four images per row. Place model comparisons side by side and label task, scene, model, round, candidate, and review status.

Use the generic rework and branding procedures when results are rejected or accepted. Auto-QC evidence can inform a rework record, but it must not be inserted into the provider prompt or silently alter the approved creative direction.

## Storyboard keyframes

When image work is the first stage of storyboard_to_i2v, label the result as a generated_keyframe rather than a final still-image deliverable. The keyframe prompt covers static product identity, setting, composition, lighting, and continuity with adjacent shots; keep camera movement and temporal action in the separate motion prompt.

For an approved fully automated video batch, the user approves the keyframe candidate count and selection policy before generation. The system may select a keyframe automatically only under that approved policy, must retain all alternatives and its quality-check evidence, and must flag any shot whose product identity, composition, or continuity cannot be verified safely.
