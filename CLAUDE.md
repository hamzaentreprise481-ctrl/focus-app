@AGENTS.md
@FOCUS_PRODUCT.md

# FOCUS — shared project memory (ChatGPT, Codex, Claude Code)

This repository is the knowledge base shared between assistants. Read before changing anything:

- `FOCUS_PRODUCT.md` — product contract (imported above; it wins on product questions).
- `docs/STATUS.md` — current verified state, blockers, next action. Start here.
- `docs/ARCHITECTURE.md` — repository, branches, Supabase, Vercel, AI pipeline, test commands.
- `docs/DECISIONS.md` — dated decisions and what is still undecided.
- `docs/PRODUCT.md` — open product questions not settled by the contract.
- `docs/handoffs/CLAUDE_STATUS.md`, `docs/handoffs/WORK_STATUS.md` — detailed history of earlier sessions (October 2026). Historical: `docs/STATUS.md` is the current state.

## Method

- The documentation is the source of truth for product vision and past decisions. Technical status is whatever the code, GitHub, Vercel and Supabase show today: verify, and record any contradiction with its evidence. No access means "not verified", never "validated".
- Start read-only. Identify the branch, commit and environment before proposing a change.
- Do not restart the project, recreate an existing feature, or change the interface or architecture needlessly.
- Never apply a missing migration automatically: read it, its dependencies and the state of the target database first. Synchronising is not an authorisation to migrate, deploy or touch production (see "Changes requiring explicit approval" in `FOCUS_PRODUCT.md`).
- After every significant task or merged pull request: update the relevant documents, record decisions, update `docs/STATUS.md` (state, blockers, evidence). Keep done, tested, merged and deployed apart. Never mark unverified work as complete.
- Never put API keys, passwords, tokens, personal-data exports or student data in the documentation.
