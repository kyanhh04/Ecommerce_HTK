# AGENTS.md

## Skills
Skills live in `.agents/skills/` (fallback: `skills_tutorial/`).
Load a skill only when the task matches its trigger. Do not read skills that are not triggered. Read only that skill's `SKILL.md`, and open `resources/` or `examples/` only when the skill points to them.

| Task | Skill | Required action |
|---|---|---|
| Generate, modify, or refactor FE UI/code | `code-generation` | Follow `SKILL.md` and strictly adhere to `ecommerce-fe-spec.md`. |
| Create or save a database schema | `database-schema-validator` | Run its validation script before saving. |
| Write a git commit | `git-commit-formatter` | Use Conventional Commits (`feat`, `fix`, `docs`, `refactor`, `chore`, ...). |
| Create a new source file | `license-header-adder` | Prepend the header from `resources/HEADER_TEMPLATE.txt`. New files only. |
| Convert JSON to Pydantic models | `json-to-pydantic` | Follow the format in `examples/`. |

If no skill matches, proceed without searching the skills folder.

## Code Rules
- If a skill covers the task, follow it. Never guess its rules.
- For frontend UI/code generation, ALWAYS read and adhere to `ecommerce-fe-spec.md` (design tokens, single accent color, typography, 7 allowed icons, mobile-first, microcopy, component specs).
@[ecommerce-fe-spec](./ecommerce-fe-spec.md)
- Preserve existing comments, docstrings, and architecture. Edit only what the task requires.
- Match the surrounding code's style and naming.

## Verification
- Run checks once, after all edits are done. Never after each edit.
- Scope checks to changed files or the related test module. Do not run the full suite unless asked.
- Skip lint/tests for docs-only, comment-only, or config-text changes.
- If a check fails, fix the cause and re-run only the failing check.

## Output
- Keep replies short: what changed and the check result.
- Ask a question only when blocked. Otherwise state the assumption and continue.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
