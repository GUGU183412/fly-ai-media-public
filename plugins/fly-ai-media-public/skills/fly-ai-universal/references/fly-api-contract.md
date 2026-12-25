# FLY API contract

## Successful command

```json
{
  "ok": true,
  "taskId": "task-id",
  "status": "queued",
  "assets": [],
  "warnings": []
}
```

## Failed command

```json
{
  "ok": false,
  "error": {
    "code": "FLY_API_KEY_MISSING",
    "message": "Set FLY_API_KEY before using paid FLY API capabilities.",
    "retryable": false
  }
}
```

## Task lifecycle

```text
created -> queued -> running -> succeeded
                            |-> failed
                            `-> cancelled
```

Use the local task ID for CLI commands. The runtime stores the FLY API task ID internally so interrupted work can resume without another paid submission.

For a new task, append `--wait` to `run` to submit and poll every 1.5 seconds
for one bounded slice. If the result remains `running`, resume with `task poll`
using the same local task ID; do not submit the paid task again.

## Concurrent batches

Batch input:

```json
{
  "jobs": [
    {
      "name": "image-1",
      "capability": "fly.image.generate",
      "input": { "prompt": "A cinematic poster", "profile": "fast" }
    },
    {
      "name": "video-1",
      "capability": "fly.video.generate",
      "input": { "prompt": "A cinematic shot", "profile": "fast", "duration": 5 }
    }
  ]
}
```

Create with `batch run --input <file> --idempotency-key <key>`. The engine
submits no more than 15 remote jobs, queues overflow, polls active jobs
concurrently, and returns one ordered `jobs` array. Repeat `batch wait
<batchId>` while aggregate status is `running`.

Aggregate terminal status is `succeeded`, `cancelled`, or
`completed_with_errors`. A job failure does not stop unrelated jobs. `batch
cancel` cancels submitted non-terminal jobs and locally cancels jobs that have
not yet been submitted.

## Assets

A successful terminal task returns local asset records:

```json
{
  "id": "asset-id",
  "taskId": "task-id",
  "api": "FLY API",
  "mediaType": "image",
  "mimeType": "image/png",
  "path": "/local/path/to/asset.png",
  "size": 1024,
  "sha256": "checksum"
}
```

Use `path` for delivery. Verify that the file exists before reporting completion.

## Retry rules

- Retry only errors whose `retryable` value is `true`.
- Resume polling when a task already has a FLY API task ID.
- Retry asset download independently from media generation.
- Treat cancellation as idempotent.
