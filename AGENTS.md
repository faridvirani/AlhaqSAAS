<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project Search Guidance

- Avoid scanning the full project by default; generated folders and bundled output are large.
- Prefer targeted searches in likely source folders, for example: `rg -n "text" app components lib`.
- Exclude build/dependency output when broader search is needed: `rg -n "text" -g '!node_modules' -g '!.next' -g '!out' -g '!dist' -g '!build'`.

## Deployment

- Do not deploy changes unless the user explicitly asks for a deployment. Save and review changes locally by default.
