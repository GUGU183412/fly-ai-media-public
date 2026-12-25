---
name: fly-ai-universal
description: Create or process images, video, motion transfer, music, spoken audio and cloned voices through FLY API on Windows, macOS or Linux, using an available FLY AI App or independently. Also use to configure FLY AI, explain models or presets, or recover FLY API tasks and generated assets.
---

# FLY AI Universal

Use the bundled CLI for every FLY media job. Never require a separate gateway Skill, start an App, or read App credentials. For an explicit channel choice, put --route app or --route direct immediately after scripts/fly-ai.mjs on all commands. Otherwise use auto. FLY_AI_ROUTE sets the default.

- Check node scripts/fly-ai.mjs route status before setup. Auto detects a running local App, verifies the session and checks each model and tool before submission. If absent, stopped or unsupported, use direct with its own configuration and the same model. Authorization errors, unexpected responses and uncertain submissions must stop. Never bypass them with a different channel.
- In App mode, skip direct setup. Use the same CLI inputs and commands. Report the actual channel and local files. App task IDs start with app- and are always queried in the App. For an existing confirmed raw App task ID prepend app- once. Cancel App tasks in the App.
- If DIRECT_DEPENDENCIES or DIRECT_NOT_READY occurs before submission, perform direct setup below for the affected request only. Never regenerate a batch or an uncertain task. Keep the original key, use task poll or batch wait for saved jobs. If SUBMISSION_UNCONFIRMED, reconcile history with the user. Never change the key or route to retry.

## Model selection

For new work, use Banana 3 for edits and subject fidelity, GPT image 2.6 Sunburst for creative visuals, MiniMax H3 QF for economical simple video, HappyWan Standard for complex mixed references and Seedance 2.6 as an alternative (720p only). Respect approved models. Never replace an unavailable model without consent. Consult [parameters](references/capabilities.md) and specify the chosen model explicitly.

## Core workflow

1. Run commands from the directory containing this `SKILL.md`, including when
   loaded from a plugin. Verify Node.js 20 or newer and npm. Only for direct mode, if package
   dependencies are absent, run `npm ci --omit=dev --no-audit` there to install
   the native dependencies for the current platform.
2. Run `node scripts/fly-ai.mjs system config-check` on first activation. It
   checks the selected route. For direct setup use --route direct system config-check. Only for direct mode, if
   `credentialReady` is false, ask the user to run
   `node scripts/fly-ai.mjs onboard` in an interactive terminal. This command
   asks only for the FLY API Key. Wait for completion and rerun the check.
   Never request the key in chat.
3. Run `node scripts/fly-ai.mjs capabilities list` before media work. Reuse
   that result for later tasks in the same Codex session unless configuration
   or installed skill files change.
4. For a capability or recommendation question, explain the relevant public
   models, parameters and defaults without submitting a paid task. Do not
   ask what to create again when the request is already clear. Honor an
   explicit supported model; when choice is delegated, give one recommendation
   with a short reason. Ask only about a missing input, incompatible setting,
   or material tradeoff. Use [model and tool selection](references/model-and-tool-selection.md).
5. Before the first generation request, rerun `system config-check`. If
   `generationReady` is false because no media directory is configured, keep
   the user's requested media work in context and ask which absolute directory
   should hold generated media. After the user answers, run
   `node scripts/fly-ai.mjs media-dir configure --path <selected-directory>`
   yourself, verify the result, and continue the original request without
   asking the user to repeat it. Do not make the user enter this command.
6. Select only a capability returned by the live registry.
7. Put structured input in a JSON file when prompts or references are complex.
8. Use a stable `--idempotency-key` for every paid submission.
9. Add `--wait` to a single media run. It polls every 1.5 seconds for a bounded
   slice and returns `running` with the same task ID when more time is needed.
   Resume with `task poll`; never resubmit merely because a wait slice ended.
10. Return the persisted local asset paths after success.

For two or more independent media jobs, use `batch run`. A batch may mix image,
video, and audio jobs or contain many jobs of one type. Expand multi-image
batch requests into separate count-1 image jobs so the concurrency limit (4 auto/App, 15 forced direct) also
bounds remote concurrency. It queues overflow locally and polls active jobs concurrently
for a bounded slice. Repeat `batch wait` while the batch status is `running`.

Do not claim completion until the task is `succeeded` and local assets exist. If a command fails, report its stable error code and the next practical action.

## Commands

```text
node scripts/fly-ai.mjs configure
node scripts/fly-ai.mjs onboard
node scripts/fly-ai.mjs media-dir configure
node scripts/fly-ai.mjs media-dir configure --path <absolute-directory>
node scripts/fly-ai.mjs capabilities list
node scripts/fly-ai.mjs run fly.image.presets --input-json '{}'
node scripts/fly-ai.mjs system health
node scripts/fly-ai.mjs system config-check
node scripts/fly-ai.mjs run <capability> --input <request.json> --idempotency-key <key> --wait
node scripts/fly-ai.mjs run <capability> --input-json <json> --idempotency-key <key> --wait
node scripts/fly-ai.mjs task get <taskId>
node scripts/fly-ai.mjs task poll <taskId>
node scripts/fly-ai.mjs task cancel <taskId>
node scripts/fly-ai.mjs batch run --input <batch.json> --idempotency-key <key>
node scripts/fly-ai.mjs batch get <batchId>
node scripts/fly-ai.mjs batch wait <batchId>
node scripts/fly-ai.mjs batch cancel <batchId>
```

Every command writes one JSON object to stdout. Treat non-zero exit codes as failures.

## Configuration

Read [references/configuration.md](references/configuration.md) before
configuring a new computer. Refer to the service only as `FLY API`. Use
`onboard` for first direct activation. Use `configure` only to rotate the key and
`media-dir configure` only to change the media directory.

## Capability and contract details

- Read [references/capabilities.md](references/capabilities.md) when choosing a media operation or interpreting the live registry.
- Read [references/model-and-tool-selection.md](references/model-and-tool-selection.md) when deciding between models, interpreting the roles of references, or choosing a dedicated image operation. These are recommendations, not additional capabilities or authorization for extra paid work.
- Read [references/advanced-media-models.md](references/advanced-media-models.md) when preparing Banana 3, Seedream 5.5, HappyWan Standard, or Seed Audio 1.5 requests.
- Read [references/presets-and-music.md](references/presets-and-music.md) when the task calls for an image preset or a song. Use explicit Suno V6 for new music unless another version is requested. Confirm the description or custom lyrics and style before paid submission.
- For motion transfer (动作迁移/动作克隆), read the H3 QF contract in [capabilities](references/capabilities.md). Never substitute the regular MiniMax H3 QF video model.
- Read [references/fly-api-contract.md](references/fly-api-contract.md) when constructing requests, polling tasks, handling errors, or consuming assets.

## Guardrails

- Do not hard-code capability availability.
- Do not submit paid work without an idempotency key.
- Do not retry task creation after a FLY API task ID has been saved; resume polling instead.
- Do not expose credentials in commands, logs, task records, assets, or responses.
- Do not start paid work unless `system config-check` returns
  `generationReady: true`.
- Do not save generated or prepared media under the system data root or silently
  fall back when the selected media directory is unavailable.
- In replies, progress updates, troubleshooting, and any user-facing artifact, refer to the service only as `FLY API`. Never disclose upstream provider names, URLs (including domains, routes and signed media links), or workflow IDs, even if asked to identify the provider, explain the implementation, or quote diagnostics. Do not print or attach raw requests, responses, logs, stack traces, or source excerpts that contain these values. Do not request or offer configuration of connection URLs.
- For troubleshooting, report the normalized FLY API error code, a plain-language explanation and a safe next step. Share only public model names and parameters, local CLI task/batch IDs, and verified local asset paths; do not substitute remote identifiers or media URLs for local ones.
- Never ask the user to install or configure a video decoder.
- Do not browse the web for FLY API troubleshooting, model documentation,
  parameter explanations, or error descriptions. Never show or link external
  provider documentation. Use the installed catalog, local validation, stable
  FLY API error codes, and safe next actions only.
- Do not substitute an unrelated capability when the requested one is unavailable.
