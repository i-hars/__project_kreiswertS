"""Write the user's prompts from every Claude Code chat that worked on this project into a Markdown table.

Usage: python3 scripts/chat-log.py   →  CONTENT/chat-log.md (local only, ignored by Git: prompts may hold private links)

Source: Claude Code transcripts in ~/.claude/projects/*/*.jsonl. A chat counts as one of this project when a
working folder, the pull line of the UserPromptSubmit hook or one of its prompts names the project; then all
its prompts are listed. Claude Code deletes old transcripts (cleanupPeriodDays), so rows already in the file
are kept and a new run only adds rows.
"""
from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

PROJECT = "kreiswertS"
TZ = ZoneInfo("Europe/Berlin")
TRANSCRIPTS = Path.home() / ".claude" / "projects"
OUT = Path(__file__).resolve().parent.parent / "CONTENT" / "chat-log.md"

# blocks the harness adds to a prompt; the user did not type them
INJECTED = re.compile(
    r"<(browser_instruction|system-reminder|ide_selection|ide_opened_file|ide_diagnostics|command-name|"
    r"command-message|command-args|local-command-stdout|local-command-stderr|local-command-caveat|"
    r"task-notification|user-prompt-submit-hook)>.*?</\1>",
    re.S,
)
PULL = re.compile(rf"Pull · [^\"]*?__project_{PROJECT} [0-9a-f]{{8}}")
NOT_TYPED = ("[Request interrupted", "Caveat:", "This session is being continued")
ROW = re.compile(r"^\| \d{4}-\d{2}-\d{2} \| ")


def prompt_text(content: str | list[dict]) -> str:
    """Text the user typed, or '' for tool results and harness messages."""
    if isinstance(content, str):
        parts = [content]
    elif any(c.get("type") == "tool_result" for c in content):
        return ""
    else:
        parts = [c.get("text", "") for c in content if c.get("type") == "text"]
    text = INJECTED.sub("", "\n".join(parts))
    text = re.sub(r'<pasted_content id="[^"]*">', "[pasted text] ", text).replace("</pasted_content>", "").strip()
    return "" if text.startswith(NOT_TYPED) else text


def chat_rows(path: Path) -> list[str]:
    """Table rows of one transcript, or [] if the chat did not work on the project."""
    related, rows = False, []
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        try:
            e = json.loads(line)
        except json.JSONDecodeError:
            continue
        related = related or PROJECT in e.get("cwd", "")
        if e.get("type") == "attachment":
            related = related or bool(PULL.search(json.dumps(e.get("attachment", ""), ensure_ascii=False)))
            continue
        if e.get("type") != "user" or e.get("isSidechain") or e.get("isMeta") or e.get("isCompactSummary"):
            continue
        text = prompt_text(e.get("message", {}).get("content", ""))
        if not text:
            continue
        related = related or PROJECT.lower() in text.lower()
        ts = datetime.fromisoformat(e["timestamp"].replace("Z", "+00:00")).astimezone(TZ)
        cell = text.replace("|", "\\|").replace("\r", "").replace("\n", "<br>")
        rows.append(f"| {ts:%Y-%m-%d} | {ts:%H:%M} | `{e.get('sessionId', '')[:8]}` | {cell} |")
    return rows if related else []


def main() -> None:
    kept = [l for l in OUT.read_text(encoding="utf-8").splitlines() if ROW.match(l)] if OUT.exists() else []
    found = [row for path in TRANSCRIPTS.glob("*/*.jsonl") for row in chat_rows(path)]
    rows = sorted(set(kept) | set(found))  # set: resumed chats repeat earlier prompts
    OUT.write_text(
        f"# Chat log – {PROJECT}\n\n"
        "Prompts typed by the user in every Claude Code chat that worked on this project "
        "(whole chat, so a few prompts concern other topics), oldest first "
        f"({len(rows)} prompts, updated {datetime.now(TZ):%Y-%m-%d %H:%M}). "
        "Chat = first 8 characters of the session ID. Rebuild: `python3 scripts/chat-log.py`.\n\n"
        "| Date | Time | Chat | Prompt |\n|---|---|---|---|\n" + "\n".join(rows) + "\n",
        encoding="utf-8",
    )
    print(f"{OUT}: {len(rows)} prompts ({len(set(found) - set(kept))} new)")


if __name__ == "__main__":
    main()
