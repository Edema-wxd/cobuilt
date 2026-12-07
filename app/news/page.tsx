import type { Metadata } from 'next';
import SiteLayout from '../../components/SiteLayout';
import { btnOrange, btnOutlineOnDark, container, eyebrowOnDark } from '../../components/ui';
import { NEWS_CATEGORIES, newsCategoryLabel, normalizeNewsCategory } from '@/lib/news-categories';
import { countWords } from '@/lib/news/post';
import { indexJsonLd, indexMetadata, jsonLdScript } from '@/lib/news/seo';
import type { IndexEntry } from '@/lib/news/seo';
import { NEWS_NAME, TIME_ZONE, articlePath } from '@/lib/news/site';

/**
 * News & insights: `/news` (docs/news-publishing.md).
 *
 * Rendered on the server, one ruled row per article on the ink surface: it
 * is browsed, so it belongs to the brand world; an article is read, so it
 * sits on paper. Each whole row is one link. Filters (category, tag, search)
 * and the page number live in the query string, so a filtered view is a
 * shareable address. A failed read still renders the page and says so.
 */

export const metadata: Metadata = indexMetadata();
export const dynamic = 'force-dynamic';

const PAGE_SIZE = 20;

interface Row extends IndexEntry {
  id: string;
  category: string;
  minutes: number;
}

type Load =
  | { kind: 'ready'; rows: Row[]; total: number; totalPages: number; counts: Map<string, number> }
  | { kind: 'unavailable' };

async function load(filters: { category: string; tag: string; q: string; page: number }): Promise<Load> {
  try {
    const news = await import('@/lib/repositories/news');
    const posts = await import('@/lib/repositories/news-posts');
    const [page, counts] = await Promise.all([
      news.list({
        page: filters.page,
        pageSize: PAGE_SIZE,
        ...(filters.category ? { category: filters.category } : {}),
        ...(filters.tag ? { tag: filters.tag } : {}),
        ...(filters.q ? { q: filters.q } : {}),
      }),
      posts.categoryCounts(),
    ]);
    return {
      kind: 'ready',
      total: page.pagination.total,
      totalPages: page.pagination.totalPages,
      counts: new Map(counts.map((c) => [c.category, c.count])),
      rows: page.results.map((row) => ({
        id: row.id,
        slug: row.slug,
        title: row.title,
        excerpt: row.excerpt ?? '',
        metaDescription: row.meta_description ?? '',
        publishedAt: row.published_at ? new Date(row.published_at).toISOString() : null,
        category: normalizeNewsCategory(row.category) ?? '',
        minutes: Math.max(1, Math.round(countWords(row.content) / 230)),
      })),
    };
  } catch {
    return { kind: 'unavailable' };
  }
}

const dayMonth = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: TIME_ZONE });
const yearOf = new Intl.DateTimeFormat('en-GB', { year: 'numeric', timeZone: TIME_ZONE });

/** "10 NOV", with the year beneath only when it is not this year. */
function BoardDate({ iso }: { iso: string | null }) {
  if (!iso) return null;
  const date = new Date(iso);
  const year = yearOf.format(date);
  return (
    <time dateTime={iso} className="flex flex-col font-mono text-[0.813rem] leading-[1.35] tracking-[0.06em] text-zinc-200 uppercase tabular-nums">
      <span>{dayMonth.format(date)}</span>
      {year !== yearOf.format(new Date()) ? <span className="text-zinc-400">{year}</span> : null}
    </time>
  );
}

function href(filters: { category?: string; tag?: string; q?: string; page?: number }): string {
  const params = new URLSearchParams();
  if (filters.category) params.set('category', filters.category);
  if (filters.tag) params.set('tag', filters.tag);
  if (filters.q) params.set('q', filters.q);
  if (filters.page && filters.page > 1) params.set('page', String(filters.page));
  const qs = params.toString();
  return qs ? `/news?${qs}` : '/news';
}

const pill =
  'inline-flex min-h-target flex-none items-center gap-2 border px-4 text-[0.688rem] font-semibold uppercase tracking-[0.14em]';
const pillOn = `${pill} border-orange bg-orange text-ink`;
const pillOff = `${pill} border-line-on-dark text-zinc-200 hover:border-white hover:text-white`;
const columnHead = 'text-[0.656rem] font-semibold uppercase tracking-[0.18em] text-zinc-400';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function Page({ searchParams }: PageProps) {
  const raw = await searchParams;
  const one = (key: string) => {
    const value = raw[key];
    return (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 200) ?? '';
  };
  const category = normalizeNewsCategory(one('category')) ?? '';
  const tag = one('tag');
  const q = one('q');
  const page = Math.max(1, Number.parseInt(one('page'), 10) || 1);
  const filtered = Boolean(category || tag || q);

  const result = await load({ category, tag, q, page });

  const categories =
    result.kind === 'ready'
      ? [
          ...NEWS_CATEGORIES.filter((value) => (result.counts.get(value) ?? 0) > 0 || value === category),
          ...[...result.counts.keys()].filter((value) => !(NEWS_CATEGORIES as readonly string[]).includes(value)).sort(),
        ]
      : [];

  return (
    <SiteLayout current="/media">
      <main className="bg-ink text-white">
        {result.kind === 'ready' && !filtered && page === 1 ? (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: jsonLdScript(indexJsonLd(result.rows)) }}
          />
        ) : null}

        <header className={`${container} intro flex flex-col gap-6 pt-11 pb-9 sm:pt-15 sm:pb-11 md:pt-18`}>
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-x-2 text-[0.688rem] uppercase tracking-[0.14em]">
              <li>
                <a className="inline-flex min-h-8 items-center text-zinc-200 hover:text-orange-on-dark" href="/">
                  Home
                </a>
              </li>
              <li className="text-zinc-400" aria-hidden="true">
                /
              </li>
              <li>
                <a className="inline-flex min-h-8 items-center text-zinc-200 hover:text-orange-on-dark" href="/media">
                  Media
                </a>
              </li>
              <li className="text-zinc-400" aria-hidden="true">
                /
              </li>
              <li className="inline-flex min-h-8 items-center text-zinc-400" aria-current="page">
                {NEWS_NAME}
              </li>
            </ol>
          </nav>
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between md:gap-10">
            <div className="flex flex-col gap-4">
              <p className={eyebrowOnDark}>Media centre</p>
              <h1 className="max-w-[16ch] text-[length:clamp(2.5rem,7vw,4.5rem)] leading-[0.98] font-normal tracking-[-0.03em]">
                What we are building, and <em className="text-orange-on-dark not-italic">why</em>.
              </h1>
              <p className="max-w-[46ch] text-[1.0625rem] leading-[1.7] text-zinc-200">
                Progress from site, press releases and plain-spoken insight on developing property in Nigeria. Every
                milestone is also recorded in each development&rsquo;s Project Passport™.
              </p>
            </div>
            <div className="flex flex-col gap-2.5 sm:flex-row md:flex-col lg:flex-row">
              <a className={btnOrange} href="/#register">
                Get updates by email
              </a>
              <a className={btnOutlineOnDark} href="/news/rss.xml">
                Follow with RSS
              </a>
            </div>
          </div>
        </header>

        <section aria-label="Filter the news" className="border-y border-line-on-dark">
          <div className={`${container} flex flex-col gap-4 py-5 lg:flex-row lg:items-center lg:justify-between lg:gap-8`}>
            <div
              className="-mx-gutter flex gap-2 overflow-x-auto px-gutter py-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:p-0 [&::-webkit-scrollbar]:hidden"
              role="group"
              aria-label="Categories"
            >
              <a className={category ? pillOff : pillOn} href={href({ tag, q })} aria-current={category ? undefined : 'true'}>
                All
              </a>
              {categories.map((value) => (
                <a
                  key={value}
                  className={category === value ? pillOn : pillOff}
                  href={href({ category: value, tag, q })}
                  aria-current={category === value ? 'true' : undefined}
                >
                  {newsCategoryLabel(value)}
                  {result.kind === 'ready' ? (
                    <span className={`font-normal ${category === value ? 'text-ink' : 'text-zinc-400'}`}>
                      {result.counts.get(value) ?? 0}
                    </span>
                  ) : null}
                </a>
              ))}
            </div>
            <form className="flex gap-2 lg:w-84" action="/news" role="search">
              {category ? <input type="hidden" name="category" value={category} /> : null}
              {tag ? <input type="hidden" name="tag" value={tag} /> : null}
              <label className="sr-only" htmlFor="news-q">
                Search the news
              </label>
              <input
                id="news-q"
                className="min-h-target w-full rounded-none border border-line-on-dark bg-transparent px-3.5 text-base text-white placeholder:text-zinc-400 focus:border-white sm:text-[0.875rem]"
                type="search"
                name="q"
                placeholder="Search the news"
                defaultValue={q}
              />
              <button className={`${btnOutlineOnDark} flex-none px-4`} type="submit">
                Search
              </button>
            </form>
          </div>
        </section>

        <section aria-labelledby="board-title" className="bg-ink-deep pt-8 pb-14 sm:pt-10 sm:pb-20">
          <div className={container}>
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
              <h2 id="board-title" className="text-[0.844rem] text-zinc-300" role="status">
                {result.kind === 'unavailable'
                  ? 'Articles unavailable'
                  : result.total === 0
                    ? 'No articles'
                    : `${result.total} article${result.total === 1 ? '' : 's'}${tag ? ` tagged “${tag}”` : ''}${q ? ` matching “${q}”` : ''}`}
              </h2>
              {filtered ? (
                <a className="inline-flex min-h-target items-center text-[0.688rem] font-semibold uppercase tracking-[0.14em] text-orange-on-dark hover:text-white" href="/news">
                  Clear filters
                </a>
              ) : null}
            </div>

            {result.kind === 'unavailable' ? (
              <div className="border-t border-line-on-dark py-10">
                <p className="text-[1.375rem]">The articles could not be loaded just now.</p>
                <p className="mt-2 text-zinc-300">Reload the page in a minute.</p>
              </div>
            ) : result.rows.length === 0 ? (
              <div className="border-t border-line-on-dark py-10">
                <p className="text-[1.375rem]">{filtered ? 'Nothing matches these filters.' : 'Nothing posted yet.'}</p>
                <p className="mt-2 text-zinc-300">
                  {filtered ? (
                    <>
                      Try a broader category, or <a className="text-orange-on-dark underline" href="/news">see everything</a>.
                    </>
                  ) : (
                    <>
                      The first update is on its way. In the meantime, see how each development is recorded in its{' '}
                      <a className="text-orange-on-dark underline" href="/passport">
                        Project Passport™
                      </a>
                      .
                    </>
                  )}
                </p>
              </div>
            ) : (
              <>
                <div className="hidden grid-cols-[6.5rem_1fr_11rem_4.5rem] gap-x-6 border-b border-line-on-dark pb-3 sm:grid" aria-hidden="true">
                  <span className={columnHead}>Posted</span>
                  <span className={columnHead}>Article</span>
                  <span className={columnHead}>Section</span>
                  <span className={`${columnHead} text-right`}>Read</span>
                </div>
                <ol>
                  {result.rows.map((row) => (
                    <li key={row.id} className="border-b border-line-on-dark">
                      <a
                        className="blog-row grid grid-cols-[5.25rem_1fr] gap-x-4 py-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange sm:grid-cols-[6.5rem_1fr_11rem_4.5rem] sm:gap-x-6"
                        href={articlePath(row.slug)}
                      >
                        <BoardDate iso={row.publishedAt} />
                        <span className="flex min-w-0 flex-col gap-1.5">
                          <span className="blog-row-title text-[length:clamp(1.25rem,2.4vw,1.625rem)] leading-[1.2] tracking-[-0.015em] text-white">
                            {row.title}
                          </span>
                          {row.excerpt ? (
                            <span className="max-w-[62ch] text-[0.938rem] leading-[1.6] text-zinc-300">{row.excerpt}</span>
                          ) : null}
                          <span className="text-[0.75rem] text-zinc-400 sm:hidden">
                            {[row.category ? newsCategoryLabel(row.category) : null, `${row.minutes} min read`]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </span>
                        <span className="hidden text-[0.844rem] text-orange-on-dark sm:block">
                          {row.category ? newsCategoryLabel(row.category) : ''}
                        </span>
                        <span className="hidden text-right text-[0.844rem] text-zinc-300 tabular-nums sm:block">
                          {row.minutes} min
                        </span>
                      </a>
                    </li>
                  ))}
                </ol>

                {result.totalPages > 1 ? (
                  <nav aria-label="Pages" className="mt-8 flex items-center justify-between gap-4">
                    {page > 1 ? (
                      <a className={btnOutlineOnDark} href={href({ category, tag, q, page: page - 1 })} rel="prev">
                        Newer
                      </a>
                    ) : (
                      <span />
                    )}
                    <span className="text-[0.844rem] text-zinc-300">
                      Page {page} of {result.totalPages}
                    </span>
                    {page < result.totalPages ? (
                      <a className={btnOutlineOnDark} href={href({ category, tag, q, page: page + 1 })} rel="next">
                        Older
                      </a>
                    ) : (
                      <span />
                    )}
                  </nav>
                ) : null}
              </>
            )}
          </div>
        </section>
      </main>
    </SiteLayout>
  );
}
