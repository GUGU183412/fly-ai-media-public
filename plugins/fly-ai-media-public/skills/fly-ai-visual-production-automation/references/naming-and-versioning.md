# 命名、版本与扁平输出

Atlas云端上线版本使用 [线上版本归档](online-version-archive.md) 的站点与版本目录；本文的扁平候选命名适用于制作阶段，不替代线上归档结构。生产素材保持独立素材流程。线上版本的款式下固定三核心目录是下文按需建目录原则的例外，见 [归档结构整理](archive-structure-maintenance.md)。

## 文件最少化与用户可读性

用户持续补充需求时，优先更新已有任务状态、选图索引和当前方案；不要每次对话新建总结、需求文档、补丁说明、重做目录或压缩包。新文件必须有具体用途：生产输入、恢复正在执行的工作、审核、重现已执行操作或正式交付；仅重复聊天内容的文件不创建。

文件创建前先查看已有入口与相关目录，选择固定归属位置。采用已有清晰结构；新任务没有结构时按需使用下列简洁分区，不为单图任务创建整套空目录：

- `原始资料/`：保留用户原文件，避免无意义复制大素材。
- `制作文件/`：生成素材、可编辑源文件；需要分类时按主副图/A+或任务分组，不按每轮对话重新建根目录。
- `审核预览/`：当前总览及需要用户查看的对比图。
- `交付成品/`：按明确交付指令生成的版本快照。
- `内部记录/`：机器记录、必要的提示词版本、脚本、恢复状态与维护备份，集中存放，不混入用户成品。

同一任务的生成结果仍按模型和轮次保持扁平，用文件名区分候选；不要再开 `pink-rework-v19`、`logo-fix-v20` 一类顶层文件夹。简单任务可省略无用分区；同一项目只维护一个清晰的当前入口。

用户可见目录、图片、审核图、交付包优先用中文业务名称，例如 `粉色-尺寸图-Banana2-第02轮-候选01.jpg`、`宽度对比-横版-1464x628.jpg`。保留有检索价值的短任务编号、模型名、尺寸和版本；不要把全部技术字段塞入用户文件名。JSON 字段、工具标识和程序依赖路径可保留英文，但放在内部记录。文件改名需同步引用，不为中文化擅自改动历史文件或破坏脚本路径。

## 少量权威记录，按状态区别保留

- 在现有任务记录/选图索引中保存当前需求、有效授权、选用版本、下一步和重要变更；不另建一份同内容日报、进度表、确认单或总结。已有多文件 schema 可继续兼容，也可用任务 ID 索引的集中记录表达同一概念。
- 未提交执行的提示词、草案、计划和当前进度可在原记录更新；只有内容影响实际生成或合成并已执行时，冻结该版本以供追溯。微小措辞讨论不单独落盘。
- 已提交生成的任务 ID、实际输入、提示词版本、模型参数、RAW、已完成审核证据及已交付快照继续保留，避免重复付费或丢失选图依据。逻辑运行/QC记录可集中保存为按稳定 ID 索引的记录或追加日志；工具确实要求独立状态文件时才拆文件。
- 当前预览可以重建更新；已用于某次明确选图的对比图需保存或记录其文件哈希、候选及位置映射，保证旧反馈可解释。不要为每次预览重新复制所有原图。
- 只有用户需要当前批次交付包时才压缩；不要为每次小改动自动制造一份新 ZIP。正式交付版本保持不可变，新的交付才建新快照，不能覆盖历史交付。
- 脚本优先复用一个可配置入口；一次性命令无需存成永久脚本。必要脚本、临时输出与修改前备份放内部记录的固定区域，不散落项目根目录。没有用户指令不删除历史原始素材、候选或交付物。

## 日常执行与整理完成条件

开始生产前，在现有任务状态中确定当前资料、制作文件、审核预览、交付和内部记录的位置；无须另建“目录规划书”。每次写文件前复用这些位置，任务结束时核对没有新增散落的根目录脚本、轮次目录或冗余压缩包。组织文件是每次工作的收尾动作，不只在最后归档时触发。

用户明确要求实际整理已知目录时，按授权执行必要的可逆分类移动；先做路径与引用检查，不重复索要已给出的整理授权。只要求方案/盘点时不移动。整理不是只复制一份新成品目录：需让当前入口与历史记录分开，处理授权范围内散落内容，并验证实际可用性。

整理旧项目必须先核对当前版本证据及待审状态，记录旧路径到新路径映射。所有迁移目标验证在指定目录内，禁止覆盖冲突文件。迁移保持资产内容不变；核对文件数/大小及必要哈希，验证当前预览、下载包、可编辑源文件和链接。不要修改历史清单伪造审批或生产记录。旧技术记录可通过映射解析，历史脚本在迁移后不能未经路径核对直接重跑。

完成时仅更新一个现有状态/整理记录，提供一个中文入口及简短结果；说明任何残留引用限制或未解决项。不能仅因文件被复制或压缩成功就宣布整理完成。

## 读取与沟通成本

继续任务时先读现有当前索引/任务摘要，只读取本轮涉及的任务和文件；不要每次递归列出全项目、重读全部提示词、打印完整机器日志或重复解析原始资料。给用户返回当前预览、成品或简短变更说明即可，技术路径仅在有用时提供。文件数量本身不直接消耗模型 token，反复扫描、读入和解释冗余内容才会增加上下文及工具输出消耗。

对于已有混乱目录，后续新增文件按固定位置存放；历史搬移、合并、改名或清理另按用户授权执行，不借规则更新自动整理旧项目。

Keep each task's generation-results directory flat by model, round, and candidate. The minimal-file rules above govern physical placement; the technical naming examples below are optional internal conventions, not mandatory user-facing English filenames.

## Project naming

When project governance is active, allocate a stable project id in the form VPA-YYYY-NNN, for example VPA-2026-001. The project folder is VPA-YYYY-NNN_BRAND_SHORT-NAME, using a short human-readable suffix only after the stable id. Do not use date-only folders, generic names such as new-project, or a client name alone.

Project status is a registry field, not part of the folder name. Do not rename a project folder when it moves from planning to production, review, or delivery. Keep the active path stable; only the approved final archive move changes its parent location.

For internal assets that need detailed retrieval keys, the following filenames illustrate available identifiers. User-facing files use the concise Chinese business names above; preserve full metadata in the internal record:

- image: TASK-001_SCENE-01_MODEL-Banana2_R01_C01_RAW_1600x1600.png
- image final: TASK-001_SCENE-01_MODEL-Banana2_R01_C01_FINAL_1600x1600.jpg
- supplied video source: TASK-001_SHOT-01_PROVIDED-SOURCE_v01.png
- generated keyframe: TASK-001_SCENE-01_SHOT-01_KEYFRAME_MODEL-Banana2_IMG-R01_C01_FINAL_1600x1600.png
- video: TASK-001_SHOT-01_I2V_MODEL-G2_VID-R01_C01_RAW_1920x1080_24fps_06s.mp4
- video final: TASK-001_SHOT-01_I2V_MODEL-G2_VID-R01_C01_FINAL_1920x1080_24fps_06s.mp4
- assembly timeline: TASK-001_SEQUENCE-01_TIMELINE-V01.json
- assembly preview: TASK-001_SEQUENCE-01_ASSEMBLY-V01_RUN-01_PREVIEW_960x540_24fps_30s.mp4
- assembled master: TASK-001_SEQUENCE-01_ASSEMBLY-V01_RUN-01_MASTER_FINAL_1920x1080_24fps_30s.mp4

Use the user's actual specification instead of the examples above. If an image has no scenes, use SCENE-01. If a video is one shot, use SHOT-01.

Prompt and plan versions used by an actual submission/run are immutable. Unsubmitted drafts update the existing working record. The following are optional internal filenames, not a requirement to create a separate file for each discussion:

- source-prompt.md for user-provided text.
- master-prompt-v1.0.md for the normalized task direction.
- model-prompt-MODEL-v1.0.txt for the clean submitted prompt.
- shot-board-v1.0.md or another approved shot-board file for video.
- keyframe-prompt-SHOT-NN-v1.0.txt for a storyboard-generated static source image.
- motion-prompt-SHOT-NN-v1.0.txt for the corresponding image-to-video motion instruction.

Freeze a new prompt or shot-board version when changed content is actually used for a run; do not create permanent versions for every unsubmitted wording change. Each candidate manifest records the exact version it used.

Round numbering is local to the exact task plus scene or shot plus model and production stage. Use IMG-RNN for generated keyframe rounds and VID-RNN for image-to-video rounds so a motion retry cannot be confused with a keyframe regeneration. Candidate numbering is local to that round. Preserve RAW, accepted/selected FINAL, run evidence, review boards needed to interpret decisions, and prior delivery snapshots unless the user explicitly directs otherwise. Regenerable current previews and unsubmitted working drafts need not gain permanent copies on every edit; retain any evidence linked to an actual approval.

Assembly versions are separate from generation rounds. Freeze `TIMELINE-VNN` once it has a run record: a content change always creates a new version, while a deterministic technical rerender with identical approved inputs retains the same assembly version and records a distinct RUN-NN. Every physical preview and master filename includes its RUN-NN, so no rerender can overwrite an earlier output. Increment ASSEMBLY-VNN when a source mapping, transition, crop, speed, audio, editorial caption, non-brand graphic, or renderer plan changes. A changed source-mapping hash or source hash invalidates descendant previews, masters, and branded derivatives until rebuilt. Keep assembly outputs and their sidecar records flat alongside other task results; do not create renderer-, machine-, or rerun-named subfolders.
