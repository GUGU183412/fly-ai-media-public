# 项目治理、总台账与安全整理

Use this reference only for new-project setup, multi-project or historical-file organization, project lookup, status update, or archive work. It complements task production; it does not make every small task into a project.

## 1. Project library

Use the user-specified project-library root. If no root is supplied for a request that needs persistent project management, ask for it before creating folders. Do not invent a global library path.

The following structure illustrates governance roles only. Prefer concise Chinese user-facing names and the minimal-file layout in [naming-and-versioning.md](naming-and-versioning.md); do not create every example directory or split related records unnecessarily. Existing configured paths and registry references remain authoritative.

A possible library structure is:

visual-production-library/

- 00-governance/: project registry, organization plans, and project-id allocation records.
- 01-untriaged/: incoming historical materials not yet assigned to a project. Do not move user source folders here automatically.
- 02-active-projects/: one stable folder per active project.
- 03-shared-assets/: reusable brand assets, verified product-reference libraries, and common approved resources. Keep client-specific raw inputs in their own project.
- 99-archive/: complete projects moved only after explicit archive instruction.

The following detailed active-project structure is optional for projects that need it, not a mandatory directory checklist. For ordinary work use the simpler layout in naming-and-versioning.md, creating only needed areas. Keep machine records and scripts under the fixed internal-record area:

VPA-YYYY-NNN_BRAND_SHORT-NAME/

- 00-raw-intake/: original task tables, attachments, and supplied media. Never rewrite them.
- 01-project-management/: project-manifest.json, organization decisions, and project-level notes.
- 02-normalized-tasks/: task records and mappings.
- 03-assets-and-mapping/: extracted references, role audit, and hashes.
- 04-prompts-and-storyboards/: prompt versions, motion prompts, and shot boards.
- 05-generation-results/: task-level results. Each task result directory remains flat by model and round.
- 06-review-and-rework/: selection index, review boards, and rework records.
- 07-branding/: approved overlay pilots and manifests.
- 08-delivery-snapshots/: immutable selected deliveries.

Use the user's existing project structure when it is already coherent. Do not reorganize it merely to match this example.

## 2. Stable project identity and registry

Allocate the next unused VPA-YYYY-NNN project id from the registry. Never reuse an id, even after archive. Add a human-readable suffix after the id; it does not define uniqueness.

Immediately before allocation, re-read the registry and reserve the next id with an atomic exclusive-create reservation under 00-governance. The reservation records a run id and expiry; an unexpired reservation is treated as unavailable even before its final registry row exists. If the exclusive create fails, re-read the registry and choose another id. Re-check both the registry and reservation ownership before committing the new project row, then release the owned reservation after commit. If the host cannot provide an atomic reservation mechanism, serialize project creation rather than allocating ids concurrently. This prevents two simultaneous project-creation runs from assigning the same id.

Maintain one human-readable central registry in 00-governance. Prefer visual-project-registry.xlsx when spreadsheet support is available; otherwise use visual-project-registry.csv. Keep a project-manifest.json inside each project as the project-local source record.

Each registry row contains at least:

- project_id, project_name, client_or_brand, project_type, media_scope, and video_routes when applicable;
- status, owner when supplied, created_at, last_activity_at, and delivery_status;
- active_path, archive_path when applicable, latest_delivery_snapshot, and project_manifest_path;
- source intake locations, duplicate_review_status, blocking_item, and concise next_action.

Allowed statuses are untriaged, planning, awaiting_approval, producing, review_rework, delivery_ready, delivered, blocked, and archived. Update the registry status rather than moving an active project between status folders.

## 3. Create a new project

For an explicit new-project request:

1. Obtain the client or brand and short project name from explicit task data or user input. If either is not reliable, ask the user rather than guessing from a filename or parent path.
2. Search the registry for exact project id, client or brand, normalized project name, supplied source locations, and known source hashes.
3. Report exact matches as existing projects and similar matches as possible duplicates. Never silently merge them.
4. If no existing project is selected, reserve and allocate the next project id, create the stable project folder, create its project manifest, and add one registry row.
5. Copy or link raw inputs only as requested. Preserve their original names and record their origin.
6. Create normalized task records only after the project container exists.

If a possible duplicate exists, ask the user whether to attach the new task to the existing project, create a separate project, or review the candidate first.

## 4. Organize historical or messy folders

For an audit, proposed plan, or ambiguous organization request, inspect and plan only. When the user explicitly asks to carry out organization of an identified folder, execute reversible classification within that scope after the checks below; do not require a redundant approval of an invented plan id. Preserve originals and history; deletion or deduplication needs explicit authorization. Follow naming-and-versioning.md for ongoing file hygiene and completion checks.

Before organization:

1. Inspect only the user-scoped folders and inventory candidate projects, task tables, delivery snapshots, raw media, duplicates, and unknown material.
2. Match files using stable evidence: existing project id, source paths, manifest relations, asset hashes, task identifiers, and explicit user labels. Names alone are weak evidence.
3. Produce an organization plan containing proposed project id, current path, proposed path, intended action, evidence, confidence, conflicts, and files that must remain untouched.
4. Flag possible duplicate projects, conflicting deliveries, missing raw sources, and unclear ownership separately.

Do not move, rename, merge, delete, or deduplicate files during plan-only work. On an explicit execute-organization request, apply only actions within the user-authorized scope and update the registry and project manifest after each completed action.

## 5. Lookup, status, and archive

For lookup, search the registry first and return project id, current path, status, latest delivery snapshot, and next action. Do not infer that a project is the latest merely because its folder has the newest timestamp.

For a status update, update the registry and project manifest only. Do not move active folders.

For archive, resolve the exact project id and active path, then confirm all of the following before any move:

- registry status is delivered, or is delivery_ready with an explicit user confirmation to archive;
- latest_delivery_snapshot exists, is readable, and matches the project manifest;
- resolved active_path is a direct child of the configured 02-active-projects directory;
- project-manifest.json project_id exactly matches the requested id;
- resolved archive destination is a direct child of the same library root's 99-archive directory and has no same-name collision.

If any check fails, report the blocking condition and do not move the project. When every check passes and the archive instruction is explicit, move the complete project, preserve its project id, and update archive_path, status, and last_activity_at. Never delete a project as part of archiving.

## 6. Invocation patterns

Use clear intent in the request:

- “Create a new visual project from this task table under [library root].”
- “Audit and propose a plan for organizing [folder]; do not move files.”
- “Execute approved organization plan PLAN-NNN for the listed items.”
- “Find the latest approved delivery for VPA-2026-001.”
- “Archive VPA-2026-001 after verifying its final delivery.”

If the user asks only for a proposal or the execution scope is unclear, produce the plan first; an explicit request to organize the identified folder authorizes reversible classification within that scope. If the request is a normal single-task production request, skip project governance unless the user asks for it.

A governance-only request ends after the requested plan, lookup, status update, archive, or approved organization operation. Do not normalize tasks, create prompts, or start production merely because the same skill can do so. Continue to the visual-production workflow only when the user explicitly requests production in the same request or after reviewing the governance result.
