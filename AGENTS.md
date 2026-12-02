# AGENTS.md

Mizzou Study Spots: a SvelteKit app for finding study spots on a campus map and scheduling study meetups. It's a solo CMP_SC 3380 (databases) project, so the SQL is the graded part. See `README.md` for setup and where each feature's SQL lives.

## Stack
- SvelteKit 3 + Svelte 5 (runes), TypeScript, Bun, Tailwind 4 + DaisyUI 5, Material Symbols via `unplugin-icons`.
- MySQL 8.4 in Docker compose (`compose.yaml`). Use Docker for services, never Homebrew.
- Handwritten SQL through `mysql2` in `src/lib/server/queries/`, with no ORM. The schema is `db/schema.sql` and must stay in 3NF.
- `scripts/` holds the campus map download/render scripts (`bun run map:download`, `bun run map:build`).

## Rules
- Follow the `modern-web-guidance` skill for any HTML, CSS or client-side JS work: native `<dialog>`, popovers, forms, accessibility and so on.
- Never run `bun run db:reset` or `docker compose down -v`. The dev database holds real accounts. After testing, delete only the rows you created.
- `.env` holds secrets. Never print it or commit it.
- Code style: tabs, single quotes, no trailing commas, print width 120. Import from `#lib/...` with `.ts` extensions.
- Keep the UI free of subtitles and helper text that a clear title or label makes unnecessary.
- Before finishing, run `bun run check`. It must report 0 errors and 0 warnings.
