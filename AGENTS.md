# oriz-broker-compare - agent guide

## Commands

Run in `site`; commands come from `site/package.json`.

- Install: `pnpm install`.
- dev: `pnpm run dev`.
- build: `pnpm run build`.
- check: `pnpm run check`.
- test: `pnpm run test`.
- preview: `pnpm run preview`.

## Ownership

- This scope is `subs/oriz-money/subs/oriz-money-broker-compare` inside the ORIZ family.
- Repository knowledge: [okf/index.md](./okf/index.md).
- Family instructions: [oriz-site AGENTS.md](../../../../AGENTS.md).
- Workspace standards: [C:/ws/AGENTS.md](../../../../../../../../AGENTS.md).
- Parent instructions: [AGENTS.md](../../AGENTS.md).
- Parent bundle: [okf/index.md](../../okf/index.md).
- Parent instructions: [AGENTS.md](../../AGENTS.md).
- Put implementation details and review lessons in the owning repository bundle. Work in the child first, then update parent Git pointers bottom-up.

## Rules

- Every broker fee needs its source and verification status. Missing fees stay not found, never guessed.
- Keep statutory charges distinct from broker-set charges. Display the general-information disclaimer and dated official source links.
- The build-data script may retain committed data when local research inputs are absent; do not present that as a fresh verification.
- Keep credentials out of tracked files. Preserve existing child work. Do not create CLAUDE.md or log.md.
