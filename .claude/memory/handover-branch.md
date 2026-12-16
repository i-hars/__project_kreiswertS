---
name: handover-branch
description: The handover work (mail, legal drafts, Docker, CI, HANDOVER.md) is part of main since PR #9 (2026-12-16); rollback point of the old demo is the tag prototype-v1
metadata:
  type: project
---

On 2026-12-15 the branch `handover-docker` got everything for passing the project on: mail, legal drafts, export and closing of accounts, Docker setup, CI, `HANDOVER.md`, `npm run handover` (ZIP). The dev team built PR #9 on top of it; with that pull request it reached `main` and the online prototype on 2026-12-16 at the user's request. Tag `prototype-v1` = the demo before that.

**Why:** the user wants to hand the app over so that others can bring it to market. Decisions: recipient still open, so `HANDOVER.md` starts with a page for decision makers; rights to be settled first (LICENSE = all rights reserved); Docker only for the server, local work stays native.

**How to apply:** work on `main` again; `handover-docker` points to the same commit and can be dropped when the user says so. After changes renew the ZIP with `npm run handover` before handing it over. [[dev-team-page-always-current]] applies again.
