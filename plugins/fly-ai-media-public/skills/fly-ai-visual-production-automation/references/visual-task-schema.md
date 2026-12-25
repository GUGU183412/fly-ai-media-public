# 视觉任务包与运行记录

Store normalized task data as UTF-8 JSON, either in existing per-task records or a compact shared record keyed by task ID. These are required information concepts, not a requirement for one new physical file per task, message, approval, or status change. Update current state in place and retain immutable executed-run/review evidence under stable IDs. Follow [naming-and-versioning.md](naming-and-versioning.md) for minimal files, Chinese user-facing names, and centralized internal storage. Adapt field names to the user's material when necessary, while preserving these concepts.

## Required task-level fields

- task_id, media_type, source_locations, task_name, status, and video_workflow_scope when media_type is video or hybrid. Use video_workflow_scope: i2v_production or assembly_only. video_production_route is required only for i2v_production.
- deliverable_spec: width, height, aspect_ratio, duration, frame_rate, format, audio, and platform fields when relevant. Keep unknown fields explicitly unknown; never assume a universal image size or video duration.
- video_parameter_plan_version and per_shot_submission_plan for generated video. Each shot-level row separates the requested deliverable from the paid provider request and is approved before submission; a batch-wide default cannot replace it.
- delivery_scope for video or hybrid tasks: `approved_video_assets`, `assembled_master`, or `both`. `approved_video_assets` may contain one or multiple selected clips and does not require a timeline manifest; `assembled_master` requires one; `both` preserves both deliverable classes.
- requested_output_count and confirmed_output_count.
- generation_provider, capability_snapshot_id, and approved_models_by_stage for any generated media. For images, propose Codex native generation plus FLY AI (GPT image 2.6 Sunburst for creative visuals, Banana 3 for faithful edits) unless the user specifies models; record each provider in the approved model-test matrix. For video, propose `FLY_AI` by default. Proposed providers become selected only through user approval, including approval of the image comparison scope.
- for generated video, model_choice_record with all compatible live FLY options shown to the user, recommended model/resolution, chosen model/resolution, selection source (`user_selected` or `user_approved_recommendation`), and approval record. Recommend `Seedance 2.0 + 720p` only when that live option supports the task; never record the recommendation itself as approval.
- model_choice_record also stores the installed CLI version, capability snapshot, required input mode and model. Use `capability_not_exposed` when a model or mode is unavailable through the installed CLI.
- for still-image work or a static `generated_keyframe` stage, `image_generation_policy` and, when requested, `image_qc_policy`. These are not valid for image-to-video/video candidate review, assembly, or branding approval.
- product_or_subject_facts, scene_or_story_requirements, confirmed_requirements, assumptions, corrections, and issues.
- assets with source_media_id, asset_id, asset_name, original_filename, original path, source location, asset role, identity fields (SKU, color, size or width, view), confidence, evidence, hash when practical, approved_for_model_input, product_group_id when relevant, identity_relationship, and a technical_probe when the asset is used in assembly. A technical_probe records actual dimensions, duration, frame rate or VFR status, audio streams/sample rate, rotation, pixel aspect ratio, alpha, and color information when applicable. Added assets must enter the same index and version mapping; a changed asset hash invalidates only the affected model-input, prompt, review and delivery descendants.
- production_plan and approval status.

Allowed media_type values are image, video, and hybrid. Allowed video_production_route values are task_table_i2v and storyboard_to_i2v. An i2v_production task with no declared route is incomplete and cannot enter paid production. An assembly_only task has no image-to-video route; it requires approved source assets, a timeline manifest as described in [scripted-video-assembly.md](scripted-video-assembly.md), and delivery_scope `assembled_master` or `both`.

Identity relationship values are same_product_multi_view, different_sku, and unknown. An unknown relationship blocks any task that needs product identity continuity until it is clarified.

## Project-governed task fields

When project governance is active, every task also records project_id, project_path, project_manifest_path, and registry_record_id. Standalone work does not need these fields.

Project id identifies the stable project container; task_id identifies work inside that container. Do not use a task id as a replacement for a project id, and do not change project_id because a project changes status.

## Model test matrix

When a task asks to compare models, create a model_test_matrix before any paid call. Each row records task_id, scene_id or shot_id, production_stage (keyframe_image or image_to_video), media type, generation provider, live capability/model name and version, capability_snapshot_id and retrieval time, supported mode, supported output specification, target versus provider-request duration for video, duration overage, uploaded reference ids, prompt or shot-plan version, candidate count, estimated cost when available, approval record, and status.

Use an explicit unavailable or needs_user_decision status when a named model cannot support a requested medium, mode, size, duration, or reference type. Never replace it with another model silently. The user chooses whether to drop that row, change its specification, or nominate a replacement.

## Image scene record

An image scene includes scene_id, title, product_references, scene_examples, layout_examples, source_prompt if supplied, visible_facts, assumptions, master_prompt, model_prompts, model_test_plan, and mapping_status.

## Image production route plan

Store image routing in the existing `production_plan`, keeping simple tasks concise. Record intent (new production, composition, rework, selection, specification change, or delivery), route-plan version, rationale, and approval scope. Related workstreams reference shared confirmed requirements rather than duplicating or silently changing them.

Each module records `module_id`, `image_task_type` (`template_asset_adaptation`, `visual_concept_design`, `routine_visual_operation`, or another explicitly described intent), `image_production_route` (`single_scene`, `layered_composition`, `full_visual_draft`, or `standard_operation`), product/reference mapping, template source, preserve/replace/adjust requirements, generation units, review units, and output variants. A batch may be summarized as `mixed`, but each module still has a concrete route. These image routes do not replace the separate video route fields.

For `routine_visual_operation`, use `standard_operation` and keep the plan lightweight: input asset, requested operation, target color/reference or other parameter, preservation constraints, output variants, chosen tool/method, and review result. Layer plans and style briefs are unnecessary unless the actual request needs them.

For `visual_concept_design`, use `full_visual_draft` and record `style_source` (`competitor_reference`, `own_brand`, or `combined`), inspected reference links/assets, style observations, versioned `style_brief`, fixed brand requirements, approved copy per draft, logo-reserved region, and cross-draft style review. Layout and text are model-generated; LOGOs are deterministic overlays. A flat draft does not imply editable layers.

For layered composition, each logical asset unit records `asset_unit_id`, module id, role (generated/reused/background-mask/text/logo), inspected template layer name or logical region, scene requirements, target aspect ratio and generation dimensions, selected candidate/file/hash, and affected output variants. Reuse `scene_id` for generated units where practical. Record unknown template-layer details as unknown rather than inventing inspected PSD structure.

Each output variant records exact delivery dimensions, selected asset mapping, approved placement/crop treatment, editable-source/export paths when available, and composition review status. A selected source change marks its dependent composition, exports, and previews `rebuild_required`; retain unrelated approved units and historical snapshots. Distinguish business-task count, generated-candidate count, and final-export count.

## Image generation and QC policy

For a still-image deliverable or a storyboard static `generated_keyframe`, `image_generation_policy` records `candidates_per_round`, `target_eligible_candidate_count`, `max_total_generation_rounds` (including the initial round), the round-scope key (task, scene, static stage, model/model-test row), approved prompt/reference/model/specification versions, and the maximum candidate count/cost exposure shown to the user.

When autonomous image review is requested, `image_qc_policy` records:

- `review_mode`: `human_only` or `auto_qc_then_human`. The latter is image-only and has no authority over image-to-video, video, assembly, overlay, or final delivery acceptance.
- `auto_retry_strategy`: normally `reroll_same_prompt`; any strategy that changes prompt, references, model, or output specification requires a separately approved versioned rework instead.
- `acceptance_criteria`: an ordered list of `criterion_id`, requirement, severity (`blocker` or `advisory`), `reference_asset_ids` and hashes, verification method (`technical`, `vision_compare`, or `human_only`), pass condition/threshold, and `unverifiable_handling` (normally `needs_human_review`).
- QC model/method, QC prompt path/version, confidence threshold, stop conditions, policy version, approval record, and `auto_selection_authorized`. Default `auto_selection_authorized` is false: `auto_eligible` still awaits user selection.
- `qc_execution_policy`: review-unit size, whether cross-candidate context is required, maximum capacity-retry attempts, backoff schedule or `Retry-After` rule, pre-approved fallback QC model when any, fallback cost disclosure, and final fallback (`pause_for_resume` or `human_review`). A fallback model is not implicitly authorized by `auto_qc_then_human`.

Use `technical` for verifiable output facts such as pixel dimensions. Use `vision_compare` only when adequate references support a visual comparison. Do not treat a physical product dimension, hidden material property, or an inadequately evidenced style fact as visually proven; record it as `unverifiable` and escalate to human review.

## Video shot record

A video task includes a shot list. Each shot has shot_id, sequence_order, intended_duration, subject/product identity constraints, environment, action, camera movement, transition dependencies, audio or dialogue notes, safety requirements, and review status.

Every `storyboard_to_i2v` shot also records the script-production reasoning contract from [video-shot-reasoning.md](video-shot-reasoning.md):

- `motion_reasoning`: `story_intent`, `initial_state`, `action_trigger`, one `primary_action` (or an explicit split/intermediate plan), `final_state`, `proof_moment`, `locked_elements`, `allowed_changes`, `forbidden_changes`, and `physical_plausibility`.
- `shot_control_mode`: `single_frame_i2v`, `first_last_frame`, `multi_keyframe_or_split`, `motion_clone`, or `blocked_or_redesign`.
- `timing_policy`: `default_5_6` or `explicit_approved`; `target_reasoning_duration_seconds`; `timing_beats`; and `duration_approval_record` for an exception.
- `anchor_frame_role`, `anchor_selection_evidence`, `frame_derivation_direction`, and `frame_generation_order` when endpoints are generated.
- `reference_selection`: each uploaded entry includes `asset_id`, hash, `input_role`, `selection_reason`, and `approved_for_model_input`; analysis-only examples remain separate.
- `start_frame_candidate_ids`, `selected_start_frame` (`asset_id` and hash), `end_frame_candidate_ids`, `selected_end_frame` (`asset_id` and hash), and `intermediate_keyframe_ids` when applicable.
- `video_reference_order`: for `first_last_frame`, exactly `[selected_start_frame.asset_id, selected_end_frame.asset_id]`; never infer order from filenames or asset timestamps.
- `endpoint_consistency_review`: `compatible`, `needs_frame_rework`, `needs_shot_split`, or `needs_human_review`, with evidence.
- `live_model_mode_compatibility`: FLY API capability, installed CLI version and capability snapshot, model, mode, status, required reference count, duration/resolution compatibility, and evidence. A generic reference array is not evidence of endpoint-control support.
- `endpoint_dependencies` and `dependent_video_candidate_ids` so a changed endpoint id/hash invalidates only linked video candidates.

Under `default_5_6`, `target_reasoning_duration_seconds` must be 5 or 6. An explicit script duration uses `explicit_approved` and retains its approval record; never silently convert it to the default.

Every generated-video shot also has a submission parameter record containing:

- `target_duration_seconds`, `approved_handle_seconds` (default 0), `provider_request_duration_seconds`, `duration_overage_seconds`, `duration_selection_reason`, and `trim_plan`;
- `delivery_width`, `delivery_height`, `delivery_aspect_ratio`, `provider_aspect_ratio`, `provider_resolution_token`, and `expected_provider_pixels` when known;
- selected provider/model/version, capability snapshot, reference mode, audio setting, candidate count, round, estimated unit/total cost when available, parameter-plan version, and approval record.

When the selected model supports `target_duration_seconds` exactly and no handles were approved, `provider_request_duration_seconds` must equal it. When exact duration is unsupported, the record must explain the smallest sufficient supported value, unavoidable overage, and deterministic trim or shot-split decision. A known target duration must be serialized explicitly into the provider request; never rely on the provider default.

For task_table_i2v, each shot also requires source_image_strategy: provided_video_source, source_image_asset_id and hash, source_motion_instruction_path and hash, model_motion_prompt_path and version, selected provider and image-to-video model, capability_snapshot_id, model-selection approval, source-image immutability status, and a row_delivery_key that maps one task-table row to one independently deliverable video clip. Preserve the user-supplied motion instruction separately from the clean provider prompt. Multiple row_delivery_key values must not be combined into a timeline unless delivery_scope includes `assembled_master` and the user explicitly approves the assembly.

For storyboard_to_i2v, each shot also requires source_image_strategy matching its `shot_control_mode`: one generated keyframe for `single_frame_i2v`; selected start/end frames for `first_last_frame`; a split or explicitly supported intermediate plan for `multi_keyframe_or_split`. Record keyframe/endpoint reference ids and hashes, image-task ids, endpoint prompt paths and versions, selected image providers/models and capability snapshots, candidate/selection policies, motion prompt path/version, selected video provider/model/mode and capability snapshot, approvals, and downstream video candidate ids. Generated endpoints are static images, never frames extracted from a generated video. Keep every static endpoint prompt separate from the motion prompt.

For assembly_only, first freeze an `ASSET-MAPPING-VNN.json` with `origin: user_supplied`, then link every shot to that mapping's path, version, and hash. Each shot requires selected_source_asset_id and hash, source in/out when the source is a video, timeline start and intended duration, fit or crop treatment status, required text/audio/editorial-caption/non-brand-graphic treatment, and assembly review status. It also links to one or more timeline asset uses or track entries when a shot has layered media. A crop or speed change is unknown until explicitly approved; do not default it from a renderer.

For any video that may enter scripted assembly, record video_clip_selection_policy when selection is automated, plus candidate scoring evidence, confidence, threshold, and a low-confidence block state. The frozen selection index is required before a final assembly render.

For a single-shot video, still create SHOT-01. For an assembled video, use the shot list as the authoritative order; never rely on a filename sort alone.

## Candidate run manifest

Create one logical manifest per candidate or provider job, in a shared indexed record or a separate file only when the tool/recovery flow needs it. Include:

- task_id, scene_id or shot_id, production_stage, generation_provider, public capability/model name and version, capability_snapshot_id, model_mode, round, candidate_id, parent_candidate when applicable.
- submitted_prompt_path and prompt_version. Every image_to_video candidate records all source-frame asset ids, roles, hashes, and upload order. A single-frame storyboard candidate records its parent keyframe; a first/last-frame candidate records both parent endpoint candidates plus `endpoint_dependencies`. These are cumulative fields, not alternatives.
- uploaded reference paths and hashes, approved request hash and output specification, stable idempotency key, backend (`fly-api-cli`), original local configuration source, capability, CLI version, task or batch/child identifier, timestamps, and persistent local RAW path(s).
- asynchronous recovery fields: task or batch ID, CLI state, last poll time, last safe error code and resume action. Legacy tasks are resumed in their original backend, not by remapping IDs.
- for video, approved parameter-plan version plus target duration, provider-request duration, excess seconds, delivery pixels, provider resolution token, aspect ratio, audio setting, and a request-versus-plan validation result captured immediately before submission.
- final export path when an approved transform exists.
- technical inspection: dimensions, duration, frame rate, codec/container, audio stream, or image color profile as applicable.
- quality-check result, review status, rework request id, and selection status. Human gallery statuses are pending, pass, rework, rejected (explicit rejection), and not_selected (unselected candidate). Automatic non-selection uses decision_origin=auto_selection and is derived from passes in the same task + batch. Only rework requests a retry. For image auto-QC, also record the image-QC policy version, qc_run_id, aggregate state (`auto_eligible`, `auto_failed`, `qc_pending_capacity`, or `needs_human_review`), and linked QC record path.

Include the model_test_matrix row id when the candidate belongs to a comparison.

When a generated_keyframe is selected, record its child_video_candidate_ids in the keyframe manifest or its adjacent derivation record. The parent candidate, exact source-image file and hash, and each dependent video candidate must be resolvable in both directions.

Run manifests are records of facts. Put review reasoning or rewrite plans in separate Markdown or JSON records, not in the submitted prompt.

## Image auto-QC record

Create an immutable logical QC record for each completed auto-QC pass, separate from generation-prompt content; it may be an entry in a shared append-only review log rather than a new physical file. It contains qc_run_id, task/scene/static-stage/model scope, candidate id and file/hash, source reference ids/hashes, generation manifest path, image-QC policy and QC-prompt versions, actual reviewer/model, technical inspection, and one result per criterion: `pass`, `fail`, or `unverifiable`; confidence; concise evidence; and any defect code. It also records the aggregate decision (`auto_eligible`, `retry_allowed`, or `needs_human_review`), eligible-count progress, current versus maximum total round, parent candidate/rework id when applicable, and the next action. An `unverifiable` blocker cannot be aggregated as pass or used to trigger a blind automatic retry.

Record every unsuccessful QC infrastructure attempt separately with candidate or chunk ids, actual reviewer/model, attempt number, started/completed time, normalized state (`capacity_deferred`, `rate_limited`, `timeout`, `payload_too_large`, or `service_error`), provider error code/message, `Retry-After` when present, and next retry time/action. These attempts contain no criterion verdict. Maintain a resumable QC queue with `completed_candidate_ids`, `pending_candidate_ids`, and `active_attempt`; after the retry cap, pending candidate manifests use `qc_pending_capacity` until an approved fallback or human review resolves them. Infrastructure attempts never increment image-generation rounds or authorize rework.

## Selection index

Maintain one selection index per delivery version. It maps exactly one selected candidate to each delivery key:

- image: TASK-NNN/SCENE-NN.
- video source: TASK-NNN/SHOT-NN/KEYFRAME when storyboard_to_i2v is used.
- video: TASK-NNN/SHOT-NN. These selected-clip entries are final deliverables when delivery_scope is `approved_video_assets` or `both`; add a final assembly key only when an edited master is delivered.

The index must identify the selected file, model, round, prompt version, approval date, and any branding or assembly version. A final assembly entry also records assembly_run_id, rendered output path and hash, timeline hash, and frozen source-mapping hash. Use it to build all delivery snapshots.

## Assembly run record

Create a separate assembly-run record for each local preview or final render; it is not a provider-generation candidate manifest. At minimum record the assembly_id, timeline manifest path and hash, frozen source_mapping (kind: selection_index or user_supplied_asset_mapping; path, version, and hash), selected source asset ids and hashes, input technical probes, renderer and renderer version, composition or render-plan path and hash, exact output specification, render mode (full_preview, partial_preview, or final), output path and hash, render timestamps, technical inspection, review state, invalidation state, and parent assembly version when rerendering.

The assembly record must make it possible to reproduce a final video from the same approved inputs. It must not imply that a source asset, crop, transition, or overlay was approved unless the timeline manifest records that approval. Any change in the frozen source mapping, a source hash, or a timeline hash marks dependent assemblies and branded derivatives rebuild_required; they cannot be used for a new delivery snapshot.
