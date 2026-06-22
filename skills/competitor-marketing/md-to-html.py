"""Convert the competitor-marketing report markdown to print-ready standalone HTML.

Usage: python3 md-to-html.py <input.md> <output.html>

Handles the markdown subset the report uses: #/##/### headers, pipe tables,
-/1. lists, **bold**, *italic*, [text](url) links, bare URLs, --- rules,
paragraphs. Markdown links and bare URLs become real <a> anchors so they stay
clickable in the HTML and in the Chrome-rendered PDF. Table header rows render
white-on-dark even when cells are bolded (th strong inherits the header color).
"""
import html as html_mod
import re
import sys

if len(sys.argv) != 3:
    sys.exit("usage: md-to-html.py <input.md> <output.html>")
SRC, OUT = sys.argv[1], sys.argv[2]

text = open(SRC).read()


def inline(s):
    # Escape first; html.escape only touches & < > so [](), markdown markers survive intact.
    s = html_mod.escape(s, quote=False)
    # Inline code spans `like this` -> <code> (run before the other inline subs).
    s = re.sub(r"`([^`]+?)`", r"<code>\1</code>", s)
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<!\*)\*([^*]+?)\*(?!\*)", r"<em>\1</em>", s)
    # Markdown links [text](url) -> anchor. Run before bare-URL autolinking so the
    # URL inside () is consumed here and not double-wrapped below.
    # Allow one level of balanced parentheses inside the URL (e.g. Wikipedia _(company) pages,
    # report URLs ending in (2026)) so the link is not truncated at the first ')'.
    s = re.sub(r"\[([^\]]+?)\]\((https?://(?:[^()\s]|\([^()\s]*\))*)\)", r'<a href="\2">\1</a>', s)
    # Bare URLs -> anchor, but not ones already inside an href="..." (guarded by the
    # lookbehind on the quote). Trailing sentence punctuation is left outside the link.
    s = re.sub(
        r'(?<![">])(https?://[^\s<>")\]]+[^\s<>")\].,;:!?])',
        r'<a href="\1">\1</a>',
        s,
    )
    return s


body = []
title = "Report"
lines = text.split("\n")
i = 0
in_ul = in_ol = False


def close_lists():
    global in_ul, in_ol
    if in_ul:
        body.append("</ul>")
        in_ul = False
    if in_ol:
        body.append("</ol>")
        in_ol = False


while i < len(lines):
    line = lines[i]
    if line.startswith("|"):
        close_lists()
        raw = []
        while i < len(lines) and lines[i].startswith("|"):
            raw.append(lines[i])
            i += 1
        parsed = []
        for r in raw:
            if re.match(r"^\|[\s:|-]+\|$", r):
                continue
            # Split on UNESCAPED pipes only, then unescape "\|" -> "|", so a literal pipe inside a
            # cell (e.g. a one-line summary or a title) does not over-split the row into extra columns.
            cells = re.split(r"(?<!\\)\|", r.strip().strip("|"))
            parsed.append([c.strip().replace("\\|", "|") for c in cells])
        body.append("<table>")
        if parsed:
            body.append("<tr>" + "".join(f"<th>{inline(c)}</th>" for c in parsed[0]) + "</tr>")
        rows = parsed[1:]
        # An empty first cell continues the group above: merge with rowspan so the
        # group label renders as one cell with no internal borders.
        span = [1] * len(rows)
        for k, cells in enumerate(rows):
            if cells and cells[0] != "":
                n = 1
                while k + n < len(rows) and rows[k + n] and rows[k + n][0] == "":
                    n += 1
                span[k] = n
        for k, cells in enumerate(rows):
            tds = []
            for ci, c in enumerate(cells):
                if ci == 0:
                    if c == "":
                        continue
                    rs = f' rowspan="{span[k]}"' if span[k] > 1 else ""
                    tds.append(f'<td class="group"{rs}>{inline(c)}</td>')
                else:
                    tds.append(f"<td>{inline(c)}</td>")
            body.append("<tr>" + "".join(tds) + "</tr>")
        body.append("</table>")
        continue
    if line.startswith("### "):
        close_lists()
        body.append(f"<h3>{inline(line[4:])}</h3>")
    elif line.startswith("## "):
        close_lists()
        body.append(f"<h2>{inline(line[3:])}</h2>")
    elif line.startswith("# "):
        close_lists()
        title = re.sub(r"<[^>]+>", "", inline(line[2:]))
        body.append(f"<h1>{inline(line[2:])}</h1>")
    elif line.startswith("- "):
        if not in_ul:
            close_lists()
            body.append("<ul>")
            in_ul = True
        body.append(f"<li>{inline(line[2:])}</li>")
    elif re.match(r"^\d+\. ", line):
        if not in_ol:
            close_lists()
            body.append("<ol>")
            in_ol = True
        item = re.sub(r"^\d+\. ", "", line)
        body.append(f"<li>{inline(item)}</li>")
    elif line.strip() == "---":
        close_lists()
        body.append("<hr>")
    elif line.strip() == "":
        close_lists()
    else:
        close_lists()
        body.append(f"<p>{inline(line)}</p>")
    i += 1
close_lists()

CSS = """
@page { size: A4; margin: 14mm 12mm; }
body { font-family: -apple-system, 'Helvetica Neue', Arial, sans-serif; color: #1a1a2e;
       font-size: 10.5px; line-height: 1.55; max-width: 980px; margin: 0 auto; padding: 12px; }
h1 { font-size: 21px; color: #0f2557; border-bottom: 3px solid #0f2557; padding-bottom: 8px; }
h2 { font-size: 15px; color: #0f2557; margin-top: 22px; border-bottom: 1px solid #c9d4ea; padding-bottom: 4px; }
h3 { font-size: 12.5px; color: #1d3f8f; margin-top: 16px; margin-bottom: 4px; }
p, li { text-align: justify; }
a { color: #1d4ed8; text-decoration: none; word-break: break-word; }
a:hover { text-decoration: underline; }
table { border-collapse: collapse; width: 100%; font-size: 7.6px; line-height: 1.35; margin: 10px 0; }
th, td { border: 1px solid #b9c5dd; padding: 4px 5px; vertical-align: top; text-align: left; }
th { background: #0f2557; color: #fff; }
th strong, th em, th a { color: inherit; }  /* keep bolded/linked column titles visible on the dark header */
td a { color: #1d4ed8; }
tr:nth-child(even) td { background: #f7f9fd; }
td.group { font-weight: 700; background: #eef2fa; }
tr:nth-child(even) td.group { background: #e6ecf8; }
hr { border: none; border-top: 1px solid #c9d4ea; margin: 16px 0; }
strong { color: #0f2557; }
code { font-family: 'SF Mono', Menlo, Consolas, monospace; font-size: 0.92em; background: #eef2fa; padding: 0 3px; border-radius: 3px; }
@media print { body { padding: 0; } h2, h3 { page-break-after: avoid; } table { page-break-inside: auto; } tr { page-break-inside: avoid; } }
"""

doc = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>{title}</title>
<style>{CSS}</style></head>
<body>
{chr(10).join(body)}
</body></html>"""

open(OUT, "w").write(doc)
print(f"wrote {OUT} ({len(doc)} bytes)")
