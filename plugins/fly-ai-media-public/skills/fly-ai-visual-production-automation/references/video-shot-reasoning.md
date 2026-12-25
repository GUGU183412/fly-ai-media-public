# 视频脚本生产推演与首尾帧规划

Use this reference for every `storyboard_to_i2v` shot before generating a static source image or submitting paid video generation. The purpose is to convert “how the scene should look” into an executable action plan with controlled starting and ending states.

First/last-frame is a shot-level control mode inside `storyboard_to_i2v`; it is not a third top-level video route. A task-table row whose source image must be replaced or newly generated must be explicitly converted to `storyboard_to_i2v` before using this process.

## 1. Build motion reasoning before prompts

Create `motion_reasoning` for each shot:

- `story_intent`: the pain point, selling point, or narrative purpose the shot must prove.
- `initial_state`: the visible state before the action.
- `action_trigger`: what starts the action.
- `primary_action`: exactly one main action for a normal 5–6 second shot.
- `final_state`: the visible state after the action.
- `proof_moment`: the frame or state that proves the intended message.
- `locked_elements`: product identity, structure, material, person, clothing, camera, composition, and lighting that must remain unchanged.
- `allowed_changes`: positions, poses, open/closed state, contact state, or deformation explicitly allowed by the script.
- `forbidden_changes`: product redesign, color change, new objects, identity change, unwanted text, wrong contact, or other prohibited drift.
- `physical_plausibility`: direction, force/contact relationship, occlusion change, and temporal order.

If the script cannot establish the start state, end state, or one main action without inventing a material product claim, mark only that shot `needs_shot_clarification`.

## 2. Select one shot control mode

Use exactly one `shot_control_mode`:

- `single_frame_i2v`: the subject state is stable and the shot needs only a camera move, ambient motion, or a small non-critical action. Use one approved source frame.
- `first_last_frame`: the shot has a visible state A → state B and the result composition, product state, or contact relationship must be controlled. Use one approved start frame and one approved end frame.
- `multi_keyframe_or_split`: the shot contains more than one primary action or the endpoint difference is too large for a reliable interpolation. Prefer separate 5–6 second sub-shots. Use intermediate keyframes only when the live tool explicitly supports them.
- `motion_clone`: verify live_model_mode_compatibility (status supported, tool fly.motion.clone, model H3 QF, expected_reference_count 2). Require two approved inputs with roles characterImage and motionVideo (up to 10 seconds). No prompt or first-frame preprocessing.
- `blocked_or_redesign`: the live models cannot satisfy the required control mode, references, duration, resolution, or action structure. Explain the exact incompatibility and offer model change, shot split, or action redesign.

Do not choose `first_last_frame` merely because two images exist. Do not choose `single_frame_i2v` merely because a previous workflow generated one keyframe.

## 3. Choose the more constrained endpoint as the anchor

For a first/last-frame shot, score both endpoints qualitatively and record `anchor_selection_evidence`. The endpoint with the stronger product, contact, composition, proof, or existing-approval constraints becomes `anchor_frame_role`.

中文执行原则：自动判断首尾两端，选择“约束更强”的一端先生成和验收，不固定首帧优先或尾帧优先。

Consider:

- where the product structure and selling point are clearest;
- whether the endpoint is the `proof_moment`;
- whether the person/product contact must be exact;
- whether an approved or high-confidence asset already exists;
- whether the other endpoint can be derived without changing identity;
- whether an error at that endpoint would invalidate the shot.

Use one `frame_derivation_direction`:

- `forward_derivation`: generate/approve the start frame, then derive the end frame.
- `reverse_derivation`: generate/approve the end frame, then reverse-reason the earlier start frame.
- `independent_with_shared_anchors`: generate both endpoints separately from the same approved identity, environment, and camera references when one endpoint cannot safely derive the other.

Never hard-code “always start first” or “always end first.” The anchor must be approved before producing a dependent endpoint or video. Endpoint still-image prompts describe only the visible static state. The motion prompt separately describes the A → B action, timing, camera behavior, and exclusions.

## 4. Default action reasoning duration is 5–6 seconds

Use `timing_policy: default_5_6` unless the script contains a different duration that the user explicitly approves.

Choose 5 seconds for one clear, limited state change. Default beats:

- 0–1 秒：稳定展示起始状态。
- 1–4 秒：完成一个主要动作。
- 4–5 秒：稳定展示结果。

Choose 6 seconds when the shot must show material response, support/contact, a slower transition, or a proof hold. Default beats:

- 0–1 秒：动作准备和起始状态。
- 1–4.5 秒：完成主要状态变化。
- 4.5–6 秒：保持结果并证明痛点解除或卖点成立。

Do not request 10 seconds for a 5- or 6-second plan when the approved live model supports the exact value. If a shot contains multiple main actions, split it or plan supported intermediate frames rather than squeezing it into six seconds. A script-provided exception uses `timing_policy: explicit_approved` and records `duration_approval_record` without silently normalizing the requested duration.

## 5. Select the smallest approved reference set

Build `reference_selection` before each endpoint image generation. Every uploaded item records `asset_id`, SHA-256, `input_role`, `selection_reason`, and `approved_for_model_input: true`.

Supported reasoning roles include:

- `product_identity_reference`
- `subject_identity_reference`
- `environment_continuity_reference`
- `camera_composition_reference`
- `motion_reference`
- `anchor_frame_reference`
- `derived_start_frame`
- `derived_end_frame`
- `intermediate_keyframe`
- `adjacent_shot_continuity_reference`

Prefer this minimal order when deriving the other endpoint:

1. the approved anchor frame, which locks the accepted scene, subject, product, and camera;
2. original product or multi-view product references needed to preserve structure/material;
3. only the person or environment continuity reference missing from the anchor;
4. an approved motion reference only when the selected tool supports it.

A scene/layout example remains `analysis_only` unless the user approves it as a model input. Conflicting SKU, color, size, identity, camera, or endpoint-state evidence blocks only the affected shot.

## 6. Review endpoint compatibility before paid video

Create `endpoint_consistency_review` and require status `compatible` before first/last-frame submission. Check:

- identical product/SKU/color/size/structure;
- identical person, clothing, and body proportions;
- compatible camera, focal appearance, composition, environment, and key light;
- only `allowed_changes` differ;
- a physically plausible path exists between endpoints;
- the difference fits the approved 5–6 second timing;
- the selling point is visible at `proof_moment`.

Other statuses are `needs_frame_rework`, `needs_shot_split`, and `needs_human_review`. Existing image QC may assist endpoint review, but video final acceptance remains human review。视频最终验收必须由人工完成。

Record `video_reference_order` explicitly as `[selected_start_frame.asset_id, selected_end_frame.asset_id]`. Reversing the two assets reverses or corrupts the intended action, so the pre-submit gate must reject any other order.

## 7. Verify live FLY AI compatibility

Read the installed FLY API CLI capability catalog before model choice and submission. 通用 `referenceImages` 字段不能证明支持首尾帧。Require an explicit mode or model contract in `live_model_mode_compatibility`; see [execution and recovery](environment-setup.md).

换句话说：`referenceImages` 只是通用素材字段，不能证明模型具备首尾帧控制能力。

The 2026-09-29 Manifest exposed `MiniMax H3 QF` with `qfVideoMode: first-last-frame`, exactly two image references, integer durations 5–15 seconds, and 480p/720p/1080p. Treat this as an observed snapshot, not a permanent catalog. Do not infer the same support for Seedance or any future model without its live schema.

Filter models in this order: control-mode support, exact 5/6-second support, resolution/aspect ratio, identity requirements, audio, then cost/speed. If the user's chosen model is incompatible, use `blocked_or_redesign` until the user approves a compatible model or revised shot.

## 8. Deterministic pre-submit gate

Run the bundled validator after semantic planning and immediately before any paid video call:

```powershell
node scripts/validate_video_shot_plan.cjs <shot-plan.json>
```

The module exports:

- `validateVideoShotPlan(plan)` → `{ valid, errors }`
- `collectEndpointInvalidations(previousPlan, nextPlan)` → changed endpoint ids and dependent video candidate ids

Production automation may call the module directly with a plan object. A plan with `valid: false` cannot be submitted. The validator checks structure and live-compatibility evidence; it does not replace semantic analysis or human video acceptance.

## 9. Rework and dependency behavior

- Endpoint identity/composition defect: regenerate only the affected endpoint, repeat consistency review, and mark its dependent videos `rebuild_required`.
- Motion/timing defect with approved endpoints: keep both endpoints and rerun only the video stage.
- Multiple-action or implausible-path defect: split/redesign the shot; do not keep rerolling the same invalid plan.
- Changed start/end asset id or hash: invalidate only video candidates linked through `endpoint_dependencies`.

## 10. TASK-002 / EAR-S03B example

- `story_intent`: prove neck support as the person settles onto the ear-hole pillow.
- `initial_state`: same person lightly raises head and neck; shoulders remain on the bed; a natural gap remains above the pillow.
- `primary_action`: head and neck slowly settle onto the pillow.
- `final_state`: head and neck rest stably on the support zone; pillow identity and structure remain unchanged.
- `proof_moment`: the settled support relationship in the end frame.
- `shot_control_mode`: `first_last_frame`.
- `anchor_frame_role`: `end_frame`.
- `frame_derivation_direction`: `reverse_derivation`.
- `target_reasoning_duration_seconds`: `6`.
- reference set: approved end frame + original product identity image + only necessary subject/environment continuity reference.
- forbidden changes: purple artifact, changed ear holes, redesigned pillow, replaced person, recomposed camera, added LOGO/text.

Execution order: approve end frame → derive and approve raised-head start frame → pass endpoint consistency review → choose an explicitly compatible live model → approve and submit the two ordered endpoints with the separate A → B motion prompt → human-review the completed video.
