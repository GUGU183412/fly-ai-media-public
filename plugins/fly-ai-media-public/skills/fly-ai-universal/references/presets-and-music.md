# Image presets and music

## Image presets

Use the free local `run fly.image.presets --input-json '{}'` to discover preset IDs, names, input requirements and suggested output parameters. It does not need a FLY API Key or media directory. For a preset run, use `fly.image.generate` with `presetId`; add `prompt` for the user's description and `references` for the declared images. This uses reference editing when references are provided. Ordinary editing without a preset continues to use `fly.image.edit`.

Read the preset's `requirement`: `prompt` needs text, `image` needs at least one `references` image, and `prompt_or_image` needs either. For a turnaround sheet, look up the actual preset ID and give only the user's additional guidance in `prompt`; do not paste the compiled template. Keep explicit supported values. Omitted values use the model-compatible preset defaults. A panorama without true `2:1` support is a wide-image approximation; disclose the chosen ratio before submission if it matters. For portrait texture settings, choose values from `portraitDimensions`; do not guess undocumented tags. A preset does not change the model or the count. Split independent outputs into count-1 batch jobs.

## Music generation

`fly.music.generate`: choose `model: "Suno V6"` explicitly for new tasks. Use `description` (1–3000 characters) with optional boolean `instrumental` for a musical idea or instrumental. Alternatively supply `title`, `lyrics` and comma-separated `tags` together; never mix modes. Suno V5.5 accepts only that custom format and remains the compatibility default when model is omitted. No references or voice-clone fields.

- When the user gives custom lyrics, preserve their text, spacing and line breaks. Ask only for the missing choices needed to submit.
- Confirm the description or custom fields before paying. For a one-sentence V5.5 request, draft and confirm the title, lyrics and style tags first. Do not rewrite an approved V6 description into lyrics.
- Submit once with a stable `--idempotency-key`. Poll the saved task ID with `task poll`. A `downloadPending` response means the same task needs to be checked again; already saved tracks can be reused. Verify every returned audio file and provide the paths. Cover art is not a playable track.
- If `MUSIC_SUBMISSION_UNCONFIRMED` reports no confirmed remote task ID, keep the local task record and stop. Reconcile the original request before trying a new key. Do not automatically submit a second music job.
