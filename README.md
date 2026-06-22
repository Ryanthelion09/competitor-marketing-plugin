# competitor-marketing

A Claude Code plugin that tracks the **latest marketing activity** of AI cybersecurity companies (Kai, Armadin, Astelia, Artemis, Cogent, Zafran, Vega) every time it's invoked — the most recent posts in each company's own blog/newsroom plus third-party media coverage in external outlets, each with a publication date and an embedded link.

It is the sibling of the [`competitor-claims`](https://github.com/Ryanthelion09/competitor-claims-plugin) plugin: that one compares product *claims*; this one tracks marketing *output and coverage* over time.

## What it does

Each run:

1. **Gathers live data** via a multi-agent workflow. Per company, a **Blog** agent and a **Coverage** agent run concurrently, then a **Verify** agent runs once both complete:
   - **Blog** — finds the blog/newsroom/resources/press section and inventories the most recent posts (last ~6 months plus the latest ~12), capturing title, publication date, URL, content type, theme, and a one-line summary, plus cadence and dominant themes.
   - **Coverage** — sweeps external outlets (news, trade/security press, funding/launch coverage, analyst mentions, podcasts/webinars, contributed bylines, awards, conference presence) over the last ~18 months, prioritizing **earned** media over self-issued PR-wire releases.
   - **Verify** — adversarially re-fetches a sample of cited posts and articles to confirm publication dates and that links resolve, flagging anything stale, mis-dated, dead, or not found.
   - Sites that block crawlers fall back to the Internet Archive (snapshot date recorded); when a blog index is blocked, targeted web searches surface recent post URLs.
2. **Synthesizes a report** focused on each company's latest marketing activity: executive summary, an activity-at-a-glance comparison table, per-company sections with separate **owned-content** and **third-party-coverage** tables (every row dated, every title a clickable link, newest first), cross-cutting observations, a "changes since last run" diff, and a sources/caveats appendix. Owned content and earned media are tracked separately; PR-wire and investor-authored pieces are labeled, not counted as earned.
3. **Saves the report** as a dated PDF + HTML (plus the markdown source). On the **first run** it asks where to save and remembers the location; **subsequent runs** save there automatically.

## Installation

```
/plugin marketplace add https://github.com/Ryanthelion09/competitor-marketing-plugin
/plugin install competitor-marketing@kai-marketing-tools
```

## Usage

```
/competitor-marketing
```

Optionally pass extra companies or a focus area (e.g. "last 90 days only", "earned media only") as arguments. To change the standing roster, edit the table in `skills/competitor-marketing/SKILL.md`.

## Requirements

- Claude Code with web access (WebFetch/WebSearch) and the Workflow tool — runs spawn ~21 subagents and take 10–20 minutes.
- `python3` (markdown→HTML rendering; stdlib only).
- An HTML→PDF converter — tries Chrome/Chromium/Edge/Brave headless (which preserves clickable links in the PDF), then `wkhtmltopdf`, `pandoc`, `weasyprint`. Without one, the report is saved as HTML+markdown instead.

## Files

| File | Purpose |
|---|---|
| `skills/competitor-marketing/SKILL.md` | The repeatable procedure (roster, workflow invocation, report structure, ask-once-then-remember save flow) |
| `skills/competitor-marketing/marketing-workflow.js` | Multi-agent orchestration script (Blog ∥ Coverage → Verify, per company) |
| `skills/competitor-marketing/md-to-html.py` | Print-styled markdown→HTML converter with clickable-link support |
| `skills/competitor-marketing/html-to-pdf.sh` | HTML→PDF with converter fallback chain |
