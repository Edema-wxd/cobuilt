# News publishing

How articles are written, checked, published and served. Built on the blog
blueprint: Markdown bodies, a live 18-point checklist for search and answer
engines, and every machine-readable output a modern article needs.

## Writing in the console

`/admin/news` lists every article, drafts and scheduled ones included, with
its state, word count and checklist score. From there:

- **New article** opens the editor.
- **Import .md files** turns up to 10 Markdown files (200 KB each, 900 KB
  together) into drafts. A taken address gets `-2` to `-5`.
- **Download the template** gives a filled example with every frontmatter
  field the importer reads.

The editor (`/admin/news/<id>`):

- **Main column**: headline, address (`/news/<slug>`, follows the headline
  until you edit it), summary, an import box, and the Markdown body with Write
  and Preview tabs, a toolbar, Ctrl/⌘ + B, I, K, and image upload by button or
  drag and drop. Dropping a `.md` file on the body imports it.
- **Publish panel**: publish date in West Africa Time (empty publishes now, a
  future date schedules), "Mark as updated today" for real changes to a live
  article, Publish/Schedule, Save draft, Update, Unpublish. Ctrl/⌘ + S saves.
  Links to the saved preview (`/admin/news/<id>/preview`), the live page and a
  `.md` download.
- **Sidebar panels**: Checklist, Search (with a Google result preview), Answer
  engines (short answer, takeaways, questions, steps), Sources, Images and
  sharing (cover with its description, social title, description and image,
  with a share preview), Author and topics, Advanced (canonical, noindex).

The checklist is guidance only: nothing in it blocks a publish. Publishing
does require a body, and a cover image needs its description.

## Permissions

| Action | Permission |
| --- | --- |
| Read the list and the editor | `news:read` |
| Create, save drafts, import, upload images | `news:write` |
| Publish, schedule, update a live article, unpublish | `news:publish` |
| Delete a draft (never-published articles only) | `news:delete` (admin) |

## States

An article is public when it is not deleted, has a `published_at`, and that
date has passed. So:

- **Draft**: no `published_at`.
- **Scheduled**: `published_at` in the future. It goes live on its own; pages
  revalidate within 60 seconds.
- **Published**: `published_at` in the past.

Unpublishing moves the date into `held_published_at`, so publishing again
restores the original date unless a new one is given. `ever_published` is set
by a database trigger the first time an article has a date.

Changing a published article's address records the old one in
`news_article_slugs`; the old address answers with a permanent redirect (308).
Mixed-case addresses redirect to lower case. Drafts, deleted and unknown
articles answer with a real 404.

## Public outputs

| Address | What it is |
| --- | --- |
| `/news` | The index: category filters, search, pages of 20 |
| `/news/<slug>` | The article, with JSON-LD (BlogPosting, BreadcrumbList, FAQPage, HowTo, Organization, WebSite) |
| `/news/<slug>.md` | The article as Markdown for language models (`X-Robots-Tag: noindex`, canonical `Link` header) |
| `/news/<slug>/card` | The generated 1200 × 630 share card |
| `/news/rss.xml` | The latest 20 articles, full text |
| `/sitemap.xml` | Static pages, services, projects and articles |
| `/robots.txt` | Same rules for search and AI crawlers |
| `/llms.txt` | The site in brief, with the latest articles |

## Markdown

Rendered by `src/lib/news/markdown.ts` (markdown-it, HTML off). Raw HTML in a
body shows as text and never runs. Links must be `https:`, `mailto:`, `tel:`
or site paths; images must be `https:` or site paths. `##` and `###` headings
get ids and build the "On this page" list. The headline is the page's one
`#` heading, so sections start at `##`.

## Images

Uploaded into the media library (docs/media-library.md) through UploadThing's
`libraryImage` route: PNG, JPEG or WebP, up to 4 MB. "From library" on the
body toolbar, the cover and the social image picks one already on the site
instead; a picked cover brings its description with it when the field is
empty.

## Database

Migration `0024_news_blueprint.sql` adds the blueprint columns to
`news_articles`, the slug history table, the image table and the
`ever_published` trigger.

To run migrations in production from GitHub: Actions, "Migrate production
database", Run workflow. Pick `status` to see what is pending, `up` to apply
it. It reads the repository secret `PRODUCTION_DATABASE_URL` (the unpooled
connection string). Or run it from your own machine:

```bash
DATABASE_URL=<unpooled production URL> DATABASE_SSL=true npm run db:migrate
```
