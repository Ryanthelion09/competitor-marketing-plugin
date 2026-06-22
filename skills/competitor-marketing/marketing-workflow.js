export const meta = {
  name: 'competitor-marketing-activity',
  description: 'Live sweep of AI cybersecurity competitor blogs/newsrooms plus third-party media coverage, capturing recent marketing activity with publication dates and source links',
  whenToUse: 'Invoked by the competitor-marketing skill; always re-fetches live data because marketing activity changes constantly',
  phases: [
    { title: 'Blog', detail: 'one agent per company — recent owned content (posts, press, resources) with dates + links' },
    { title: 'Coverage', detail: 'one agent per company — third-party media coverage in external outlets (runs concurrently with Blog)' },
    { title: 'Verify', detail: 'after Blog + Coverage complete: spot-check publication dates and links, flag stale/mis-dated/dead items' },
  ],
}

// args may arrive as a JSON object or a JSON-encoded string depending on the caller — handle both,
// and fall back to the canonical roster from SKILL.md if none is provided.
const input = typeof args === 'string' ? JSON.parse(args) : (args || {})
const COMPANIES = (input.companies && input.companies.length) ? input.companies : [
  { name: 'Kai', domain: 'kai.security' },
  { name: 'Armadin', domain: 'armadin.com' },
  { name: 'Astelia', domain: 'astelia.io' },
  { name: 'Artemis', domain: 'artemissecurity.com' },
  { name: 'Cogent', domain: 'cogent.com' },
  { name: 'Zafran', domain: 'zafran.io' },
  { name: 'Vega', domain: 'vega.io' },
]
const TODAY = input.date || 'the run date (caller did not pass one)'

const AMBIGUITY_NOTE = 'Several of these names are ambiguous — e.g. Cogent Communications is an unrelated ISP, and "Artemis"/"Kai" collide with unrelated products. Before recording anything, confirm it refers to the AI cybersecurity company at the listed domain.'

const BLOG_SCHEMA = {
  type: 'object',
  required: ['company', 'site_status', 'blog_url', 'cadence', 'dominant_themes', 'recent_posts', 'pages_reviewed'],
  properties: {
    company: { type: 'string' },
    site_status: { type: 'string', description: "'ok', or note redirects, rebrands, 'domain mismatch - site actually at <url>', 'blocked - used Wayback snapshot <date>', or 'no blog found'" },
    blog_url: { type: 'string', description: 'the URL of the blog / newsroom / resources / press section actually used' },
    cadence: { type: 'string', description: "qualitative posting frequency, e.g. '≈weekly', 'a few posts/month', 'sporadic', 'none in last 6 months'" },
    dominant_themes: { type: 'array', items: { type: 'string' }, description: 'the recurring topics/angles across recent posts' },
    recent_posts: {
      type: 'array',
      description: 'the most recent posts, newest first — last ~6 months plus the latest ~12 regardless of date',
      items: {
        type: 'object',
        required: ['title', 'date', 'url', 'type', 'summary'],
        properties: {
          title: { type: 'string' },
          date: { type: 'string', description: "publication date as YYYY-MM-DD, or 'undated' if the source genuinely shows none — never guess" },
          url: { type: 'string', description: 'direct link to the post' },
          type: { type: 'string', description: 'blog-post | press-release | product-update | whitepaper | report | case-study | webinar | video | newsletter | other' },
          theme: { type: 'string', description: 'one- or two-word topic tag' },
          summary: { type: 'string', description: 'one-line description of the post' },
        },
      },
    },
    notable_campaigns: { type: 'array', items: { type: 'string' }, description: 'recurring series, report/launch campaigns, event tie-ins, or content franchises' },
    pages_reviewed: { type: 'array', items: { type: 'string' } },
  },
}

const COVERAGE_SCHEMA = {
  type: 'object',
  required: ['company', 'coverage', 'notes'],
  properties: {
    company: { type: 'string' },
    coverage: {
      type: 'array',
      description: 'third-party media coverage in external outlets, newest first, prioritizing the last ~18 months',
      items: {
        type: 'object',
        required: ['outlet', 'title', 'date', 'url', 'type', 'summary'],
        properties: {
          outlet: { type: 'string', description: 'the publication / podcast / site name' },
          title: { type: 'string' },
          date: { type: 'string', description: "publication date as YYYY-MM-DD, or 'undated' — never guess" },
          url: { type: 'string' },
          type: { type: 'string', description: 'news | trade-press | funding | analyst | podcast | webinar | byline | award | interview | pr-wire | conference | other' },
          earned: { type: 'boolean', description: 'true = independent/earned coverage; false = self-issued press release or PR-wire pickup' },
          summary: { type: 'string', description: 'one-line description of the coverage' },
        },
      },
    },
    notes: { type: 'string', description: "overall read on the external footprint, e.g. 'low footprint — only PR-wire', or which outlets recur" },
  },
}

const VERIFY_SCHEMA = {
  type: 'object',
  required: ['company', 'checked', 'issues', 'overall_assessment'],
  properties: {
    company: { type: 'string' },
    checked: {
      type: 'array',
      items: {
        type: 'object',
        required: ['title', 'verdict'],
        properties: {
          title: { type: 'string' },
          verdict: { type: 'string', description: 'confirmed | wrong-date | dead-link | not-found | stale | could-not-check' },
          note: { type: 'string' },
        },
      },
    },
    issues: { type: 'array', items: { type: 'string' }, description: 'anything that smells wrong overall — fabricated dates, items not actually recent, links to the wrong company' },
    overall_assessment: { type: 'string' },
  },
}

function blogPrompt(c) {
  return `You are doing competitive analysis of PUBLIC marketing material. Today is ${TODAY}.

Target company: ${c.name} — start at https://${c.domain}

If WebFetch/WebSearch are deferred, load them via ToolSearch (query "select:WebFetch,WebSearch"). Then:
1. Fetch the homepage and find the link to the company's OWNED content hub — usually /blog, but also check /news, /newsroom, /resources, /press, /insights, /research, /library. Use the section that holds dated articles/posts.
2. Open that section's index and identify the MOST RECENT posts. Capture every post published in the last ~6 months, and if there are fewer than ~12 in that window, keep going back until you have the latest ~12. For each post, open it (or read the listing) and record: exact title, publication date (look at the post page byline/metadata, the listing, or the URL slug — record as YYYY-MM-DD, or 'undated' if the source truly shows none; NEVER guess a date), the direct URL, the content type, a one- or two-word theme tag, and a one-line summary. Also note the posting cadence and the dominant recurring themes.
3. Sanity check: if ${c.domain} is unreachable, parked, redirects elsewhere, or clearly hosts something that is NOT an AI cybersecurity product, use WebSearch ("${c.name} AI cybersecurity") to find the company's actual current website, record what happened in site_status, and analyze the correct site instead. If the site blocks automated fetching (e.g. Cloudflare 403), fall back to the most recent Internet Archive / Wayback Machine snapshot (https://web.archive.org/web/https://${c.domain}) and record the snapshot date in site_status. When fetching a Wayback snapshot, use curl via the Bash tool instead of WebFetch (load Bash via ToolSearch if deferred) — WebFetch is unreliable against archive.org's wrapper. Because a snapshot is frozen, it may miss the newest posts — when blocked, ALSO run WebSearch queries like "site:${c.domain}/blog", "${c.name} blog 2026", "${c.name} announces" to surface recent post URLs, and say so in site_status. ${AMBIGUITY_NOTE}

The deliverable is an inventory of this company's RECENT MARKETING OUTPUT as it appears TODAY (ignore any prior knowledge of this company). Accuracy of dates and URLs matters more than volume — a reader will click these links. If the company has no blog or has not posted in 6+ months, record that honestly in site_status/cadence rather than padding the list.`
}

function coveragePrompt(c) {
  return `Third-party media coverage sweep. Today is ${TODAY}. Target: ${c.name} (AI cybersecurity company, site https://${c.domain}).

If WebSearch/WebFetch are deferred, load them via ToolSearch (query "select:WebFetch,WebSearch"). Find coverage of ${c.name} in EXTERNAL outlets — NOT the company's own site. Run at least 5 searches across these angles, prioritizing the last ~18 months:
- News & trade press (e.g. security trade publications, tech press): "${c.name} cybersecurity", "${c.name} security" news.
- Funding / launches / partnerships / customer wins: "${c.name} funding", "${c.name} raises", "${c.name} launches", "${c.name} partners".
- Analyst & market coverage (Gartner / Forrester / IDC mentions, market guides, landscape posts).
- Podcasts, webinars, and contributed/bylined articles by ${c.name} staff in external outlets.
- Awards, rankings, and conference presence (RSA, Black Hat, etc.).

For each item record: outlet name, exact title, publication date (YYYY-MM-DD, or 'undated' — never guess), the URL, the type, a one-line summary, and whether it is EARNED (independent journalism/analysis) vs. a self-issued press release or PR-wire pickup (set earned=false for the latter). ${AMBIGUITY_NOTE}

Several of these are early-stage startups; if a company has little or no external footprint, record that as the finding (in notes) rather than inventing coverage. Do not list pages from ${c.domain} itself as third-party coverage.`
}

function verifyPrompt(c, merged) {
  const blogPosts = (merged.blog && merged.blog.recent_posts) || []
  const coverage = (merged.coverage && merged.coverage.coverage) || []
  return `Adversarial fact-check of recency, dates, and links. Today is ${TODAY}. Below is the marketing activity another analyst gathered for ${c.name} — recent blog posts and third-party coverage.

Pick the ~6 most consequential items overall (prefer the items the report will headline: the newest posts and the most significant coverage, spanning both lists). For each, load WebFetch via ToolSearch (query "select:WebFetch") if deferred, then open the cited url and check: (a) the link resolves to the claimed item, (b) the publication date is accurate, (c) the item is genuinely recent (not a years-old piece presented as current). Verdicts: confirmed, wrong-date, dead-link, not-found, stale, could-not-check. Then flag in 'issues' anything that smells wrong overall — fabricated or guessed dates, items attributed to the wrong company, "recent" items that are actually old, or owned content mislabeled as third-party coverage.

BLOG POSTS:
${JSON.stringify(blogPosts)}

THIRD-PARTY COVERAGE:
${JSON.stringify(coverage)}`
}

log(`Live marketing sweep of ${COMPANIES.length} company blogs + external coverage (data as of ${TODAY})`)

// Per company, Blog and Coverage are independent sweeps over different surfaces (the
// company's own site vs. external outlets), so they run CONCURRENTLY via parallel().
// Verify is the only real dependency and runs once both complete. Across companies the
// pipeline keeps items independent, so one company can be verifying while another is still
// sweeping — all bounded by the workflow's global concurrency cap. parallel() never rejects:
// a failed sweep resolves to null in the pair, so partial (blog-only / coverage-only) data
// is still carried into Verify and the synthesis rather than dropping the company.
const results = await pipeline(
  COMPANIES,
  c =>
    parallel([
      () => agent(blogPrompt(c), { label: `blog:${c.name}`, phase: 'Blog', schema: BLOG_SCHEMA }),
      () => agent(coveragePrompt(c), { label: `coverage:${c.name}`, phase: 'Coverage', schema: COVERAGE_SCHEMA }),
    ]).then(([blog, coverage]) => ({ company: c.name, domain: c.domain, blog, coverage })),
  (merged, c) =>
    merged
      ? agent(verifyPrompt(c, merged), { label: `verify:${c.name}`, phase: 'Verify', schema: VERIFY_SCHEMA })
          .then(verification => ({ ...merged, verification }))
      : null
)

const ok = results.filter(Boolean)
if (ok.length < COMPANIES.length) {
  const failed = COMPANIES.filter((c, i) => !results[i]).map(c => c.name)
  log(`WARNING: sweep failed for: ${failed.join(', ')}`)
}
return { date: TODAY, companies: ok }
