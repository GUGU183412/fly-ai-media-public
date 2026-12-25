'use strict';

const CONTROL_MODES = new Set([
  'single_frame_i2v',
  'first_last_frame',
  'multi_keyframe_or_split',
  'motion_clone',
  'blocked_or_redesign',
]);

const MOTION_FIELDS = [
  'story_intent',
  'initial_state',
  'action_trigger',
  'final_state',
  'proof_moment',
  'locked_elements',
  'allowed_changes',
  'forbidden_changes',
  'physical_plausibility',
];

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasAsset(asset) {
  return Boolean(asset && hasText(asset.asset_id) && hasText(asset.sha256));
}

function addError(errors, code, path, message) {
  errors.push({ code, path, message });
}

function validateVideoShotPlan(plan) {
  const errors = [];
  if (!plan || typeof plan !== 'object') {
    addError(errors, 'PLAN_REQUIRED', '$', 'Video shot plan must be an object.');
    return { valid: false, errors };
  }

  if (!CONTROL_MODES.has(plan.shot_control_mode)) {
    addError(errors, 'SHOT_CONTROL_MODE_INVALID', 'shot_control_mode', 'Use one declared supported shot control mode.');
  }

  const reasoning = plan.motion_reasoning;
  if (!reasoning || typeof reasoning !== 'object') {
    addError(errors, 'MOTION_REASONING_REQUIRED', 'motion_reasoning', 'Motion reasoning is required before video submission.');
  } else {
    for (const field of MOTION_FIELDS) {
      const value = reasoning[field];
      const present = Array.isArray(value) ? value.length > 0 : hasText(value);
      if (!present) {
        addError(errors, 'MOTION_REASONING_INCOMPLETE', `motion_reasoning.${field}`, `${field} is required.`);
      }
    }
    if (Array.isArray(reasoning.primary_actions) && reasoning.primary_actions.length > 1) {
      const planned = plan.shot_control_mode === 'multi_keyframe_or_split'
        && (Array.isArray(plan.intermediate_keyframe_ids) && plan.intermediate_keyframe_ids.length > 0
          || plan.split_shot_plan);
      if (!planned) {
        addError(errors, 'MULTI_ACTION_REQUIRES_SPLIT_OR_INTERMEDIATE', 'motion_reasoning.primary_actions', 'Multiple primary actions require a split-shot or intermediate-keyframe plan.');
      }
    } else if (!hasText(reasoning.primary_action)) {
      addError(errors, 'MOTION_REASONING_INCOMPLETE', 'motion_reasoning.primary_action', 'Exactly one primary action is required unless a split or intermediate plan is declared.');
    }
  }

  if (plan.timing_policy === 'default_5_6') {
    if (![5, 6].includes(plan.target_reasoning_duration_seconds)) {
      addError(errors, 'DEFAULT_REASONING_DURATION_INVALID', 'target_reasoning_duration_seconds', 'Default action reasoning duration must be 5 or 6 seconds.');
    }
  } else if (plan.timing_policy === 'explicit_approved') {
    if (!Number.isFinite(plan.target_reasoning_duration_seconds) || !hasText(plan.duration_approval_record)) {
      addError(errors, 'APPROVED_DURATION_EXCEPTION_INCOMPLETE', 'duration_approval_record', 'An explicit duration exception requires a numeric duration and approval record.');
    }
  } else {
    addError(errors, 'TIMING_POLICY_REQUIRED', 'timing_policy', 'Use default_5_6 or explicit_approved.');
  }

  if (!Array.isArray(plan.timing_beats) || plan.timing_beats.length === 0) {
    addError(errors, 'TIMING_BEATS_REQUIRED', 'timing_beats', 'At least one timing beat is required.');
  }

  const references = plan.reference_selection;
  if (!Array.isArray(references) || references.length === 0 || references.some((item) => (
    !item
    || !hasText(item.asset_id)
    || !hasText(item.sha256)
    || !hasText(item.input_role)
    || !hasText(item.selection_reason)
    || item.approved_for_model_input !== true
  ))) {
    addError(errors, 'REFERENCE_INPUT_INCOMPLETE', 'reference_selection', 'Every uploaded reference needs an asset id, hash, input role, selection reason, and model-input approval.');
  }

  if (plan.shot_control_mode === 'single_frame_i2v' && !hasAsset(plan.selected_source_frame)) {
    addError(errors, 'SINGLE_FRAME_SOURCE_REQUIRED', 'selected_source_frame', 'Single-frame image-to-video requires one selected source frame.');
  }

  if (plan.shot_control_mode === 'first_last_frame') {
    if (!hasAsset(plan.selected_start_frame) || !hasAsset(plan.selected_end_frame)) {
      addError(errors, 'FIRST_LAST_ENDPOINTS_REQUIRED', 'selected_start_frame|selected_end_frame', 'First/last-frame mode requires selected start and end assets with hashes.');
    }
    if (plan.endpoint_consistency_review?.status !== 'compatible') {
      addError(errors, 'ENDPOINT_REVIEW_NOT_COMPATIBLE', 'endpoint_consistency_review.status', 'Both endpoints must pass consistency review before video submission.');
    }
    const compatibility = plan.live_model_mode_compatibility;
    if (compatibility?.status !== 'supported'
      || !hasText(compatibility.tool)
      || !hasText(compatibility.model)
      || compatibility.mode !== 'first-last-frame') {
      addError(errors, 'LIVE_MODE_NOT_EXPLICITLY_SUPPORTED', 'live_model_mode_compatibility.status', 'First/last-frame support must be explicit in the live capability snapshot.');
    }
    if (compatibility?.expected_reference_count !== 2) {
      addError(errors, 'FIRST_LAST_REFERENCE_COUNT_INVALID', 'live_model_mode_compatibility.expected_reference_count', 'The approved live mode must declare exactly two endpoint references.');
    }
    if (!['start_frame', 'end_frame'].includes(plan.anchor_frame_role)) {
      addError(errors, 'ANCHOR_FRAME_ROLE_REQUIRED', 'anchor_frame_role', 'Select the more constrained start or end frame as the anchor.');
    }
    if (!Array.isArray(plan.anchor_selection_evidence) || plan.anchor_selection_evidence.length === 0) {
      addError(errors, 'ANCHOR_SELECTION_EVIDENCE_REQUIRED', 'anchor_selection_evidence', 'Record why the selected endpoint is more constrained.');
    }
    if (!['forward_derivation', 'reverse_derivation', 'independent_with_shared_anchors'].includes(plan.frame_derivation_direction)) {
      addError(errors, 'FRAME_DERIVATION_DIRECTION_REQUIRED', 'frame_derivation_direction', 'Declare how the two endpoints are generated.');
    }
    const expectedOrder = [plan.selected_start_frame?.asset_id, plan.selected_end_frame?.asset_id];
    if (!Array.isArray(plan.video_reference_order)
      || plan.video_reference_order.length !== 2
      || plan.video_reference_order[0] !== expectedOrder[0]
      || plan.video_reference_order[1] !== expectedOrder[1]) {
      addError(errors, 'FIRST_LAST_REFERENCE_ORDER_INVALID', 'video_reference_order', 'Upload the selected start frame first and the selected end frame second.');
    }
  }

  if (plan.shot_control_mode === 'multi_keyframe_or_split') {
    const hasIntermediate = Array.isArray(plan.intermediate_keyframe_ids) && plan.intermediate_keyframe_ids.length > 0;
    if (!hasIntermediate && !plan.split_shot_plan) {
      addError(errors, 'MULTI_ACTION_REQUIRES_SPLIT_OR_INTERMEDIATE', 'intermediate_keyframe_ids|split_shot_plan', 'Declare intermediate frames or a shot split.');
    }
  }

  if (plan.shot_control_mode === 'motion_clone') {
    const live = plan.live_model_mode_compatibility;
    if (live?.status !== 'supported' || live.tool !== 'fly.motion.clone' || live.model !== 'H3 QF' || live.expected_reference_count !== 2) {
      addError(errors, 'MOTION_ROUTE_INVALID', 'live_model_mode_compatibility', 'Confirm H3 QF motion transfer with exactly two inputs.');
    }
    if (!Array.isArray(references) || references.length !== 2 || !['characterImage', 'motionVideo'].every(role => references.some(ref => ref?.input_role === role))) {
      addError(errors, 'MOTION_INPUTS_REQUIRED', 'reference_selection', 'Approve one characterImage and one motionVideo.');
    }
  }

  if (plan.shot_control_mode === 'blocked_or_redesign') {
    addError(errors, 'SHOT_BLOCKED_OR_REDESIGN', 'shot_control_mode', 'Blocked or redesign shots cannot be submitted.');
  }

  return { valid: errors.length === 0, errors };
}

function collectEndpointInvalidations(previousPlan, nextPlan) {
  const changedEndpointAssetIds = [];
  const dependentVideoCandidateIds = new Set();
  const dependencies = nextPlan?.endpoint_dependencies || previousPlan?.endpoint_dependencies || {};

  for (const field of ['selected_start_frame', 'selected_end_frame']) {
    const previous = previousPlan?.[field];
    const next = nextPlan?.[field];
    const changed = previous?.asset_id !== next?.asset_id || previous?.sha256 !== next?.sha256;
    if (!changed) continue;

    const assetId = next?.asset_id || previous?.asset_id;
    if (assetId) changedEndpointAssetIds.push(assetId);
    const linked = dependencies[assetId] || dependencies[previous?.asset_id] || nextPlan?.dependent_video_candidate_ids || previousPlan?.dependent_video_candidate_ids || [];
    for (const candidateId of linked) dependentVideoCandidateIds.add(candidateId);
  }

  return {
    changedEndpointAssetIds: [...new Set(changedEndpointAssetIds)],
    dependentVideoCandidateIds: [...dependentVideoCandidateIds],
  };
}

module.exports = {
  validateVideoShotPlan,
  collectEndpointInvalidations,
};

if (require.main === module) {
  const fs = require('node:fs');
  const path = require('node:path');
  const planPath = process.argv[2];
  if (!planPath) {
    process.stderr.write('Usage: node validate_video_shot_plan.cjs <shot-plan.json>\n');
    process.exitCode = 1;
  } else {
    try {
      const plan = JSON.parse(fs.readFileSync(path.resolve(planPath), 'utf8'));
      const result = validateVideoShotPlan(plan);
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      process.exitCode = result.valid ? 0 : 2;
    } catch (error) {
      process.stderr.write(`${error.message}\n`);
      process.exitCode = 1;
    }
  }
}
