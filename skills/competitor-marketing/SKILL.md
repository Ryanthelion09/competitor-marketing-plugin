---
name: competitor-marketing
description: Track the latest marketing activity of AI cybersecurity companies (Kai, Armadin, Astelia, Artemis, Cogent, Zafran, Vega) — the most recent posts in each company's own blog/newsroom plus third-party media coverage in external outlets — using their live websites and live web search. Produces a dated writeup with publication dates and embedded links to every post and article, and offers to save it as both a PDF and an HTML file in the "Generated Marketing Analysis" subfolder. Use when the user asks to track, summarize, or refresh competitor marketing activity, blog posts, content, newsletters, or press/media coverage.
---

# Competitor marketing-activity tracker

Track what each company in the roster below has been **publishing** (their own blog/newsroom/resources) and what has been **written about them** (third-party media coverage), based on what is live on the web **right now**. Marketing activity changes constantly, so every invocation re-fetches everything live — never reuse a previous run's data and never answer from model knowledge of these companies.

The deliverable's subject is *latest marketing activity*: recent content and earned media, each with a **publication date** and an **embedded link**. This is the sibling of the `competitor-claims` skill (which analyzes product claims); this one tracks output and coverage over time.

## Roster

| Company | Start URL |
|---|---|
| Kai | https://kai.security |
| Armadin | https://armadin.com |
| Astelia | https://astelia.io |
| Artemis | https://artemissecurity.com |
| Cogent | https://cogent.com |
| Zafran | https://zafran.io |
| Vega | https://vega.io |

This roster mirrors the `competitor-claims` skill (Kai is included as the baseline). To add or remove companies, edit this table — the workflow takes the roster as `args`. If the user passes extra companies or a focus area (e.g. "just the last quarter", "only earned media") as skill arguments, add them to the roster / weave the focus into the synthesis.

Heads-up: several names are ambiguous (Cogent Communications is an unrelated ISP; "Artemis" and "Kai" collide with unrelated products). The workflow agents are instructed to confirm they are looking at the AI cybersecurity company and to chase down the correct site if a listed domain doesn't match.

Crawler blocking: Armadin (and potentially others) serves Cloudflare 403 to automated fetchers. Falling back to the most recent Internet Archive / Wayback Machine snapshot (web.archive.org) is acceptable — record the snapshot date in `site_status` and flag the staleness in the appendix. **Armadin specifically:** although `armadin.com` blocks crawlers, the site *is* reliably captured on the Wayback Machine **with recent snapshots**, so the archive is a dependable primary source for it — not a last resort. When the live fetch 403s, go straight to the latest snapshot (`https://web.archive.org/web/2/https://armadin.com/`, or resolve the newest capture via the availability API `http://archive.org/wayback/available?url=armadin.com`) and analyze that; never report Armadin as "could not be analyzed" merely because the live site blocks the fetch. When fetching from the Wayback Machine, use `curl -sL` (follow redirects — these snapshot URLs 302-redirect, so `-L` is required or the body comes back empty) via the Bash tool rather than `WebFetch` — `WebFetch` is unreliable against archive.org's snapshot wrapper. **Blog-specific caveat:** a Wayback snapshot is frozen in time, so it may not show the *newest* posts — when a blog index is blocked, also run targeted `WebSearch` queries (e.g. `site:<domain>/blog`, `"<Company>" blog 2026`) to surface recent post URLs, and note in the appendix that recency was limited by the snapshot.

## Step 0 — setup

1. Get the run date: `date +%Y-%m-%d`.
2. Determine the **output directory**. This skill remembers where the user wants reports saved in a state file, `<this skill's directory>/.output-location` (a single line holding one absolute directory path):
   - If `.output-location` exists and is non-empty → read it; that path is the output directory for this (subsequent) run, and the save in Step 3 happens there **without asking**.
   - If it does **not** exist (or is empty) → this is the **first run**; the output directory is unset for now and will be chosen by asking the user at save time (Step 3).
3. If the output directory is known, look in it for the most recent previous **marketing** writeup — match `Competitor Marketing*.md` only (do **not** pick up `Competitor Claims*` reports; they are a different series). It feeds the "Changes since last run" section. Output directory unset, or no matching file → first run; that section will say so.

## Step 1 — gather live data

Invoke the **Workflow** tool with `scriptPath` pointing at `marketing-workflow.js` in this skill's directory and args:

```json
{
  "date": "<run date>",
  "companies": [
    {"name": "Kai", "domain": "kai.security"},
    {"name": "Armadin", "domain": "armadin.com"},
    {"name": "Astelia", "domain": "astelia.io"},
    {"name": "Artemis", "domain": "artemissecurity.com"},
    {"name": "Cogent", "domain": "cogent.com"},
    {"name": "Zafran", "domain": "zafran.io"},
    {"name": "Vega", "domain": "vega.io"}
  ]
}
```

The workflow runs in the background (typically 10–20 minutes). For each company it runs the **Blog** and **Coverage** sweeps **concurrently**, then a **Verify** pass once both complete; companies are pipelined independently, so one can be in Verify while another is still sweeping:

- **Blog** — one agent per company; finds the blog/newsroom/resources/press section and inventories the most recent posts (last ~6 months, plus the latest ~12 regardless), capturing **title, publication date, URL, content type, theme, and a one-line summary** for each, plus posting cadence and dominant themes. Dates are resolved from the post page, listing, or URL slug — and, when a page is blocked or shows no date, from a corroborating web search — so a post is left undated only when no source yields a date.
- **Coverage** — one agent per company; sweeps external outlets (news, trade/security press, funding/launch coverage, analyst mentions, podcasts/webinars, contributed bylines, awards, conference presence) over the last ~18 months, prioritizing **earned** media over self-issued PR-wire releases, capturing **outlet, title, date, URL, type, and summary**. Every date is established from the page or, when the page is dateless or blocks crawlers, from a corroborating web search — an item is left undated only when no date is findable anywhere.
- **Verify** — an adversarial spot-check per company that re-fetches a sample of the cited posts and articles to confirm publication dates and that links resolve, flagging anything stale, mis-dated, dead, or not found — and flagging any item left **undated** whose publication date is actually discoverable on the page or via a quick web search (those must be resolved, not left blank).

It returns structured JSON: `{date, companies: [{company, domain, blog, coverage, verification}]}`.

## Step 2 — synthesize the writeup

The report's subject is **each company's latest marketing activity** — what they published and what was published about them, with dates and links. Owned content (their blog) and third-party coverage are tracked separately and must never be blended.

Write the full report in markdown and present it **complete** in the conversation. **Link discipline:** every post or article row links its title as a markdown link `[Title](url)` and shows a publication date (`YYYY-MM-DD`; use `undated` ONLY when neither the source page nor a corroborating web search yields a date — if the workflow left something undated but a date is in fact discoverable, resolve it before publishing). Sort every list newest-first. The HTML/PDF converter in this skill renders these as real clickable links.

1. **Title + date** — "AI Cybersecurity Competitor Marketing Activity — <date>", with a one-line method note: all sources fetched live on that date; the recency windows used; and that the adversarial Verify pass spot-checked only a **sample** of items per company (so most cited items are single-pass, not independently re-verified). Do **not** claim or imply that every item was re-verified.
2. **Executive summary** — who is most active, the dominant content themes across the field right now, the biggest recent moves (campaigns, report launches, funding/launch coverage), and (if not the first run) the biggest changes since last run.
3. **Activity-at-a-glance table** — rows are dimensions, columns are companies; every column clearly headed by its company name. Minimum dimensions: Blog/newsroom URL, Posting cadence, Most recent post (date), Recent posts captured (count), Dominant content themes, Flagship recent piece, External coverage volume, Notable outlets, PR-wire vs earned, Events/webinars/podcasts. Keep cells terse; depth lives in the per-company sections.
4. **Per-company sections** — one per company, each containing:
   - A one-line note on cadence and dominant themes.
   - **Owned content** — a table of recent posts: columns **Date | Title | Type | Summary**, with the title linked. Newest first.
   - **Third-party coverage** — a separate table: columns **Date | Outlet | Title | Type | Summary**, with the title linked. Newest first. If a company has little or no external footprint, say so explicitly rather than omitting the section.
   - Flag any item the Verify phase marked stale / mis-dated / dead-link / not-found inline (e.g. "⚠ date unconfirmed") — never silently drop or silently "fix" it.
5. **Cross-cutting observations** — themes several companies are pushing simultaneously, content angles unique to one vendor, who is earning genuine third-party coverage vs. who is only self-publishing, and whitespace nobody is talking about.
6. **Changes since last run** — diff against the previous marketing writeup's markdown from `Generated Marketing Analysis/` (new posts, new coverage, shifts in cadence or theme); on the first run, state that.
7. **Appendix** — per company: blog/newsroom URL and pages reviewed, the recency window applied, and any `site_status` anomalies (redirects, rebrands, domain mismatches, crawler blocks with snapshot dates) and verification flags. State once that the Verify pass re-checked only a sample per company, and that items are **not** de-duplicated across companies (the same third-party article may appear under more than one vendor) — so per-company coverage counts should not be read as a global unique total.

Integrity rules: keep owned content and third-party coverage clearly separated; a self-issued press release picked up verbatim by a wire is labeled PR-wire, not earned coverage. A company the workflow marks `sweep_failed: true` (both its blog and coverage sweeps failed), or that is missing from the returned `companies` list, is reported as "could not be analyzed this run" — never backfilled from model memory and never rendered as if it had simply "published nothing". For a **partial** result (only blog OR only coverage returned), analyze what is present and state plainly that the other half could not be retrieved this run, rather than implying it is empty. Do not invent dates — but a date IS establishable if it appears on the page **or** via a corroborating web search, so resolve those rather than leaving them undated; write `undated` only when no source yields a date, and note it.

**Permanent exclusions (zero trace):** reports do not engage with endorsements or testimonials from individual people. Never name, analyze, verify, question, or otherwise comment on the individuals behind testimonials or endorsements — their identity, role, employer, or relationships — in ANY section, including "Changes since last run" and the Appendix. **"Drop silently" means the report contains NO TRACE of the exclusion:** do **not** write a sentence noting that a testimonial/endorsement was excluded, do **not** name the person or the testimonial even to say it was skipped, and do **not** leak any internal handling rule or instruction into the deliverable — forbidden phrasings include "per saved report rules", "excluded per instructions", "per memory", "per the saved rules", or any equivalent. A bylined author may appear only as neutral content metadata (e.g. "authored by …" on a post), never as an endorser to be discussed. If a workflow agent surfaces any such material, omit it entirely and move on — no explanation, no placeholder, no footnote.

**Pre-save self-check (run before Step 3):** re-scan the full drafted report — every section, including the Appendix and "Changes since last run" — for (a) any breach of the permanent exclusions above, (b) any leaked internal rule/instruction phrasing, and (c) owned content blended into a third-party-coverage table or a self-issued PR-wire/investor/partner item labeled as earned. Fix any hit (delete the offending text so the omission is silent; re-label mis-classified rows) before rendering and saving.

## Step 3 — present, then save

After presenting the writeup, save it as a `.pdf` and an `.html` file (plus the `.md` source). **Where** to save depends on whether the output directory is already known from Step 0's `.output-location`:

**First run (no `.output-location` yet) — ask once, then remember:**
- Use **AskUserQuestion** to ask where to save: "Where should I save competitor-marketing reports (PDF + HTML + MD)? I'll ask only this once and reuse your choice on future runs." Offer the project's `Generated Marketing Analysis/` subfolder (recommended) plus a couple of sensible alternatives (e.g. the project root, the Desktop), and rely on the automatic "Other" option for a custom path.
- Resolve the answer to an **absolute** directory path (`$OUTDIR`).
- **Persist it:** write that absolute path as the sole line of `<this skill's directory>/.output-location`. This is the only time the skill ever asks about location.

**Subsequent runs:** set `$OUTDIR` to the path read from `.output-location` and save there **without asking**.

Then save into `$OUTDIR`:
1. `mkdir -p "$OUTDIR"`.
2. Pick the basename `Competitor Marketing Activity <date>` once; if any file with that basename already exists in `$OUTDIR` (same-day rerun), suffix " (2)", " (3)", … and reuse that one suffix for all three files so they stay a matched set.
3. Render the markdown to HTML **directly into `$OUTDIR`** with the converter in this skill's directory: `python3 "<this skill's directory>/md-to-html.py" "<report.md>" "$OUTDIR/<basename>.html"`. It embeds A4 print CSS, turns every `[text](url)` into a real clickable link, and keeps table header rows readable (bolded company names render white on the dark header row) — do not hand-roll HTML.
4. Convert that saved HTML to PDF in the same folder: `bash "<this skill's directory>/html-to-pdf.sh" "$OUTDIR/<basename>.html" "$OUTDIR/<basename>.pdf"` — the script tries Chrome-family headless (which preserves clickable links in the PDF), then wkhtmltopdf, pandoc, and weasyprint.
5. Save the markdown source alongside as `$OUTDIR/<basename>.md` — the next run's change-tracking (Step 0) reads the previous writeup from `$OUTDIR`.
6. **Keep the HTML** — it is a deliverable alongside the PDF, so never delete it. Then confirm to the user which files were written (`.pdf`, `.html`, `.md`) and the directory used. If every PDF converter fails, the `.html` and `.md` are still saved — tell the user the PDF could not be generated and to open the HTML and use Print → Save as PDF.

If the user later wants to change the save location, delete or edit `<this skill's directory>/.output-location` and the next run will ask again (or just point the file at the new path).
