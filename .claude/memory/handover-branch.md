---
name: handover-branch
description: Handover to a new owner is prepared in the branch "handover-docker"; the live demo must stay as it is until the user decides
metadata:
  type: project
---

Since 2026-12-15 the branch `handover-docker` holds everything for passing the project on: mail, legal drafts, export and closing of accounts, Docker setup, CI, `HANDOVER.md`, `npm run handover` (ZIP). Tag `prototype-v1` = state of the live demo.

**Why:** the user wants to hand the app over so that others can bring it to market. Decisions: all six steps of the plan; recipient still open, so `HANDOVER.md` starts with a page for decision makers; rights to be settled first (LICENSE = all rights reserved); Docker only for the server, local work stays native. The online prototype must keep running exactly as it was.

**How to apply:** do not merge `handover-docker` into `main` and do not rebuild or publish the demo without the user's word. The pre-push hook publishes the project pages → push with `PAGES_SYNC=0 git push`. The rule of [[dev-team-page-always-current]] waits until the user releases the new version.
