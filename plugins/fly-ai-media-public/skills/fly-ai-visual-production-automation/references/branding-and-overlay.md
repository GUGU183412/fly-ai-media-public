# 品牌、LOGO、交付字幕与叠加层

Script-required editorial captions belong in the creative master and are reviewed with its full-duration preview. This reference covers delivery subtitles, brand LOGOs, watermarks, legal text, and other post-acceptance overlays.

Begin this process only after the user accepts the selected creative outputs and, where applicable, the unbranded creative master. Ask whether any deterministic overlay is required.

## Information required

Collect the original logo, watermark, subtitle, legal text, or other approved overlay asset; target deliverables; exact placement; size; opacity; color; safe-area constraints; timing; and whether the overlay applies to individual clips, the assembled master, or both.

Do not infer brand placement from a previous project. Treat an example image as direction only until the user confirms the target placement.

## Pilot before batch application

Produce one representative pilot:

- For still images, use one selected final image.
- For video, use a representative clip or a short preview/still that accurately reflects the final placement, scale, opacity, and timing.

Show the pilot beside the unbranded original when comparison helps. Wait for explicit visual approval before applying the overlay to all selected files. Preserve unbranded FINAL files and label branded derivatives distinctly.

## Deterministic application

For still images, the optional script scripts/apply_image_logo.cjs applies a top-left image logo using explicit width and margin ratios and writes a sidecar manifest. Use it only after placement is approved; adjust its input ratios for the approved pilot rather than guessing.

For video, keep the creative-master timeline free of delivery subtitles, brand LOGOs, watermarks, and legal overlays until the pilot is approved. Use a separate versioned overlay manifest and a deterministic compositor such as a locally available approved FFmpeg workflow or editor export. Record the unbranded master hash, timeline/source-mapping hash, start time, end time, anchor, pixels or ratios, opacity, safe-area treatment, font and subtitle source when applicable, and every export setting.

If the underlying creative master, its timeline, source selection, crop, safe area, or duration changes, mark the previous overlay pilot and all branded derivatives rebuild_required. Produce a new pilot before reapplying the overlay batch.

Never ask a generative model to redraw a logo or legal text. Never overwrite the approved unbranded result.
