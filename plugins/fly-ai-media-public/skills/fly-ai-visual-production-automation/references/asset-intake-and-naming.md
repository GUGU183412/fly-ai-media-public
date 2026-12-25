# 素材登记、辨识与补充素材同步

在任何图片生成、图生视频、分层合成或批量处理前，先完成一次素材盘点。所有用于 AI 参考、产品识别、尺寸判断、风格参考、模板定位或后期合成的图片，都必须先登记；没有可读名称或用途不明的图片不能直接进入提示词或上传。

独立素材检查、压缩和归档从 [独立素材流程](standalone-material-assets.md) 进入。Atlas 准备素材按 `完整SKU/素材类型/原文件名` 入库，兼容已有变体文件夹。默认最长边不超过 2048 px、单张不超过 5 MB，使用规范化副本。

## 前置整理

保留用户原文件不改，在现有 `原始资料/` 中登记来源；将实际要用的参考图整理到项目既有的 `制作文件/参考素材/` 或当前已配置的素材目录。不要为每轮对话创建新的素材文件夹。每张图至少确认：

- `asset_id`：稳定且唯一，例如 `RIBBON-YELLOW-01CM-FRONT-V01`；
- `asset_name`：用户可读的中文名称，例如 `黄色丝带-1厘米-正面实拍-v01.jpg`；
- `asset_role`：图片任务可使用 `product_reference`、`size_reference`、`material_reference`、`style_reference`、`template_reference`；视频推演还可使用 `product_identity_reference`、`subject_identity_reference`、`environment_continuity_reference`、`camera_composition_reference`、`motion_reference`、`anchor_frame_reference`、`derived_start_frame`、`derived_end_frame`、`intermediate_keyframe`、`adjacent_shot_continuity_reference`、`source_image` 或 `generated_keyframe`；
- 产品/SKU/颜色/宽度/长度/视角/拍摄状态等辨识字段；
- `source_path`、原始文件名、来源说明、尺寸与格式、SHA-256（适用时）；
- `approved_for_model_input`、适用任务或模块、置信度和待确认项。

尺寸是产品身份的一部分，不能只写“丝带图”。例如 1CM 与 2CM 的身份应在素材记录和适用映射中区分；宽度未知时写 `宽度待确认`，不得根据外观猜测。

## 命名规则

生产中需要新建工作文件名时使用短而明确的中文业务名称，Atlas 来源图片按所在的 SKU 文件夹及素材记录辨识：

```text
颜色-宽度-视角或用途-版本.ext
黄色丝带-1厘米-正面实拍-v01.jpg
黄色丝带-2厘米-卷材参考-v01.jpg
红色丝带-1厘米-图生视频源图-v02.png
```

内部记录保留稳定英文或短编码字段，文件名和 `asset_id` 必须能一一对应。改名后同步更新任务记录、提示词引用、上传映射、评审页和运行清单；不得只改文件名而留下旧引用。原始文件名放在 `original_filename`，不覆盖用户原始资料。

## 任务映射与防混淆

在生产计划中明确 `task_id → asset_id → file/hash → 用途`，同一产品的不同宽度、颜色、视角和版本不能共用模糊别名。生成前展示一份简短的素材对应关系；出现多个相似素材时，先按尺寸、SKU、颜色和视角核对，冲突只阻塞受影响的任务。

视频首尾帧推演还要记录 `shot_id → endpoint role → asset_id/hash → parent anchor → dependent video ids`。每张实际上传的参考图必须有 `input_role`、`selection_reason` 和 `approved_for_model_input`；只用于反推提示词的场景/布局示例标记为 `analysis_only`，不能混入上传列表。优先使用最小参考集合：已通过锚点帧、必要的原始产品身份图，再补充锚点中缺失的人物或环境连续性素材。不得为了“多给模型信息”而上传互相冲突的 SKU、人物、机位或状态图。

当首帧或尾帧的文件、asset id 或 hash 改变时，只将 `endpoint_dependencies` 中关联的视频候选标记为 `rebuild_required`；其他镜头和已经通过的无关素材继续有效。

## 后续补充素材

用户追加图片时走同一入口：先登记、探测、命名、计算哈希、分配用途，再加入现有任务映射。补充素材不能直接丢进生成目录或替换当前素材。若它替代旧版本，创建新的 `asset_id` 或版本号，保留旧映射，标记受影响的提示词、候选、评审和交付为 `rebuild_required`；不受影响的任务继续执行。素材版本变化后，重新核对对应的模型输入和评审绑定。

这一步是生产前的轻量检查，不要求为每张图片新建独立报告；在现有任务记录或素材索引中更新即可。
