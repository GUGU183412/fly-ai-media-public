# 本地评审运行：AI 结论与多对话协作

Use this only for batch review galleries, writing real AI QC results, or processing shared human review. One or two images normally stay in chat. No AI polling, extra service framework, or one-gallery-per-conversation.

## Project and task isolation

One stable project directory owns one gallery and one human review file. Related tasks share that gallery with task groups. Different projects use separate directories, browser storage keys, loopback ports, and databases. Never infer shared project identity merely from similar task names. Resolve the project root and the current conversation's task scope before reading review decisions.

Scripts are bundled with this skill; do not rebuild the application each task:

- `scripts/build_review_gallery.py --project ROOT --manifest MANIFEST` builds or refreshes `01-人工评审.html`. Use the existing current asset manifest or one fixed internal manifest, not a new file per conversation. Its JSON contains `project` and `items`; each item has `id`, `group`, `task`, `title`, `model`, `variant`, `version`, `file` (project-relative), and `sha256`. Put review images under `审核预览/`. Candidate ids must distinguish versions and formats. The builder verifies actual hashes. To upgrade an existing gallery that did not retain a separate manifest, omit `--manifest`; the builder reuses the hash-bound manifest embedded in that page. This fallback cannot create a new gallery.
- `scripts/review_server.py --project ROOT` runs a local-only save/read bridge. Use the available Python 3 executable (`python` on Windows or `python3` on macOS). Start the helper hidden on Windows; on macOS use a background shell process. This is a local review helper, not the FLY media gateway. Check the page's port and `/health` snapshot first; reuse a matching process. Do not kill an unknown listener or register global startup. New galleries allocate separate local ports; if a port becomes occupied, resolve that project's configuration explicitly. Stop only the matching project server before changing an asset snapshot, then rebuild and restart. The builder refuses live-snapshot replacement, archives old human choices in the same database, and carries forward only unchanged candidate/file/hash bindings; new versions start pending. Active work claims block snapshot migration.
- `scripts/review_workflow.py --project ROOT COMMAND` manages QC and work claims, using one `内部记录/评审工作状态.sqlite3`. Human choices remain in `内部记录/当前人工评审.json`; database writes never modify them.

No script above generates images, submits paid jobs, or authorizes production. A local server must be running for autosave. The page shows failure and retains drafts when unavailable; do not claim a save succeeded from a browser click alone.

## Direct selection and status indicators

The gallery exposes only 勾选 (toggle, multiple passes allowed), 重做, and 不通过. Display pending as a labeled status indicator, never an action button. Within the same task and production batch, one or more passes are adopted immediately; automatically mark undecided siblings not_selected with decision_origin=auto_selection. Removing the last pass restores only auto_selection siblings to pending. Preserve explicit rework, rejected, and older manual non-selection decisions. No group-finalization button or confirmation is required. Only rework requests modification; rejected and not_selected never trigger regeneration. Keep other tasks and rounds independent.

Legacy finalization endpoints are compatibility-only; do not expose them in the gallery. Existing saved passes follow the same adoption rule when the gallery connects. New rounds must use a distinct group. Retain auto-selection provenance in exports, imports and snapshot migrations.

## Actual AI review → gallery

Use the approved criteria and reviewer from image-production.md. First run technical checks; then actually inspect the candidate and necessary references with the reviewer. Do not fabricate QC from file readability, tool success, or a contact-sheet thumbnail. Existing review reuse requires the same asset hash, references, reviewer, criteria, threshold and prompt version. Change versions whenever the agreed standard changes.

Write a real candidate-level result to one reusable internal input file and invoke `qc-import --input FILE`. Required JSON fields:

- `id`, `file`, `sha256`: exact gallery candidate binding.
- `reviewer`, `prompt_version`, `criteria_version`: actual reviewer and versioned instructions.
- `confidence_threshold`: number greater than zero and at most one.
- `references`: array of project-relative `file` and `sha256` objects (empty only if the approved check requires no reference).
- `criteria`: array containing stable `id`, `requirement`, `severity` (`blocker` or `advisory`), `method`, `verdict` (`pass`, `fail`, `unverifiable`), `confidence` (0–1), and concise actual `evidence`.

The importer validates bindings, stores attributable evidence, and derives `auto_eligible`, `auto_failed`, or `needs_human_review`. It caches identical review contexts instead of repeating them. `qc-list` returns valid records; the page fetches the same records once on load or manual reconnect. Changed candidate/reference files invalidate prior records. The page displays the reviewer's name, criteria version and evidence, separately from human buttons. AI results never set a human pass/rework choice. Empty records mean not reviewed. Reviewer capacity errors remain pending under the existing capacity policy; never import them as content failures.

This integration supplies persistence and display, not an independently running AI reviewer. Codex executes the approved AI review stage during production and imports its actual result. There is no background AI token consumption. Final delivery selection remains with the user unless separately authorized.

## “评审完毕” → claim → process once

1. Read `queue --task TASK` for the current scope. It returns only unprocessed actionable `pass` and `rework` decisions, grouped by task, with fingerprints, verifying the saved snapshot and actual asset hashes. Missing notes block the affected task group. `pending` is unresolved; `not_selected` is resolved but non-actionable, so neither enters this queue. Do not read unrelated conversation histories. A task with a passed candidate does not need the other model regenerated just to complete the pair; interpret explicit rework notes within scope.
2. Before acting on a ready group, run `claim --task TASK --key KEY --owner THREAD_ID`. An SQLite transaction and unique active-task index permit one executor per task across local processes. Record the returned key/token in the existing run record. Claiming is coordination, not paid-generation authorization.
3. Follow the existing targeted-rework/approval rules, and persist provider task ids before waiting. Use the same claim for the task group's handling; reread changed requirements before a new paid submission. Another conversation must not act on a running group. Different tasks may be claimed independently without cross-thread messaging.
4. Only after the actual scoped work is finished, run `complete --key KEY --token TOKEN --result RESULT_REFERENCE`. Include the actual output/run record path or a concise no-generation disposition. Completed fingerprints are not eligible again; changed notes produce a new fingerprint, while an older running claim still blocks overlap.
5. Interrupted claims never expire automatically. The owning conversation uses `resume --key KEY --owner THREAD_ID`, checks existing provider ids and output records, and continues that same work. If the claim must be released, first reconcile external jobs and confirm no worker remains active, then use `release --key KEY --token TOKEN --result RECONCILIATION`. Never release merely due to elapsed time. This prevents interruption from causing duplicate submission.

SQLite coordination covers agents using this protocol on the same local project. It does not cancel provider jobs or control unrelated agents bypassing the helper. Do not promise cross-machine locking or exactly-once provider execution.

## Verification and honest completion

Test with isolated sample projects, never fabricated choices or QC passes in the user's gallery. Verify concurrent claiming, completed-work deduplication, version/hash rejection, save conflicts and existing review preservation. Report backend verification separately from browser UI verification; a functioning API does not prove that a user's browser saved its draft.


## Lightweight gallery cleanup

Keep all review cards in place after a decision, blur, save or reload. Only explicit view changes or filter refresh narrow the list. Display recognized round labels as 第01轮, 第02轮 with descriptive suffixes preserved. Keep original group keys, IDs, notes and assets intact. Saving a decision never submits generation. New candidates appear pending. Use fixed local scripts for filtering and saving, without AI calls or repeated full-page reads. On review completion, read only the scoped unprocessed queue; avoid rereading all images or history.

## Amazon 商品页排版预览

仅在 Amazon 主副图或 A+ 评审中启用。清单顶层设置 `"amazon_listing": true`。同一批首次交付时，在画廊链接旁主动询问一次，提供「只看画廊」和「按真实商品页排版预览」两种选择，说明后者会额外消耗 Token。用户已明确点名该预览时直接执行。未答、拒绝或仅点击复制一律继续普通评审。不要提前访问商品页、读取额外图片或生成预览。刷新、筛选、改判、重连不重复询问。

收到用户在对话中的明确同意后，优先复用已有站点、商品链接或页面截图。缺少参照时询问链接或截图，用户同意通用模拟才可按通用布局制作。按对应站点页面的真实布局，用本轮同款已选图片在项目内单独构建本地 HTML 预览，标注「本地排版预览，未上线」。主图和副图缩略图可切换，标题与卖点使用已确认文案，A+ 按模块顺序展示。若有多套候选且用户未指定，先确认使用哪套。缺失信息留空，不编造价格、评价、优惠或商品参数。禁止上传到 Amazon、重新生图或改写评审结论。返回可点击的本地预览及参照来源，相同版本优先复用。

## 整套总览
四张及以上默认整套总览。用原有图片直接浏览，免模型调用。按套系、轮次和模型分组，清单按主图、副图、A+ 模块顺序填写，variant 使用 A01、B02、C01 等。不同商品或方案可用 set_name 区分，横幅可标 layout=wide。独立图片使用不同 task，只有互为候选的图片才共用同一 task 和 group。总览点击放大后可选「评审这张」。Amazon 商品页排版预览仍须用户明确同意。

逐张评审默认紧凑显示，同一图位的各模型候选按固定模型顺序并排。清单按图位排列，同一图位各模型使用相同 task 和 group，模型名称写入 model。不同图位不要共用同一评审组。用户可切换大图评审。

## 评审交接
提醒首次使用者评完后点「下一步」，复制短指令发回原 Codex 对话。只需分享明细时点「复制评审结果」，全项目文字包括筛选外记录。复制不代表发送、提交付费生成或完成归档。收到核对请求时先只读当前任务未处理队列，部分交接跳过待评项，依用户授权再执行。

## 多模型对照
同一款、同一轮、同一图位有多个模型时，整套总览默认打开多模型对照。横向看一套，纵向对比同一图位。单击模型名称看该模型整套，从下拉菜单返回对照或分套浏览。不同模型的同一图位共用 task 和 group，跨产品的 task 必须唯一。按顺序填 variant（A01、B02、C01），缺图留空，同模型同图位多张候选全部保留。模型对照使用现有文件，不额外生成图片。
