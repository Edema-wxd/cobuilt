import { isOptimisableImage } from '@/lib/gallery';
import { renderMarkdown, asMarkdown } from '@/lib/news/markdown';
import { bylineName, jsonLdScript, postJsonLd, sectionLabel } from '@/lib/news/seo';
import type { PostRecord } from '@/lib/news/seo';
import { NEWS_PATH, SITE_NAME, TIME_ZONE, articlePath } from '@/lib/news/site';
import Image from 'next/image';
import { container } from '../ui';

/**
 * One article, as readers see it (docs/news-publishing.md): the public page
 * and the console's preview both render this, so a preview is exactly what
 * goes live. No hooks, so it renders on the server and in the console alike.
 *
 * Reading order is what a reader wants and what an answer engine parses: what
 * it is, who wrote it and when, the answer, the takeaways, the body, then the
 * steps, questions and sources. The section labels ("In short", "Key
 * takeaways", "Step by step", "Questions", "Sources", "Keep reading", "On this
 * page") are plain on purpose: they are machine-readable too.
 */

export interface RelatedArticle {
  slug: string;
  title: string;
  category: string;
  words: number;
}

const longDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: TIME_ZONE,
});

function DateText({ iso }: { iso: string }) {
  return <time dateTime={iso}>{longDate.format(new Date(iso))}</time>;
}

/** The label column's small capitals and the ruled-section heading. */
const label = 'text-[0.688rem] font-semibold uppercase tracking-[0.16em] text-[color:var(--paper-soft)]';
const sectionTitle = 'text-[1.375rem] font-normal tracking-[-0.015em] text-[color:var(--paper-ink)] sm:text-[1.5rem]';
const ruled = 'border-t border-[color:var(--paper-ink)] pt-5';

function Contents({ toc }: { toc: { level: 2 | 3; id: string; text: string }[] }) {
  return (
    <ol className="flex flex-col gap-1 text-[0.906rem] leading-[1.45]">
      {toc.map((item) => (
        <li key={item.id} className={item.level === 3 ? 'pl-4' : ''}>
          <a
            className="inline-flex min-h-8 items-center text-[color:var(--paper-soft)] hover:text-[color:var(--pin-ink)] focus-visible:text-[color:var(--pin-ink)]"
            href={`#${item.id}`}
          >
            {item.text}
          </a>
        </li>
      ))}
    </ol>
  );
}

function Cover({ post }: { post: PostRecord }) {
  if (!post.coverUrl) return null;
  const alt = post.coverAlt || '';
  return (
    <figure className="mt-8 sm:mt-10">
      {isOptimisableImage(post.coverUrl) ? (
        <Image
          src={post.coverUrl}
          alt={alt}
          width={1600}
          height={900}
          priority
          quality={85}
          sizes="(min-width: 1081px) 46rem, 100vw"
          className="block h-auto w-full"
        />
      ) : (
        // An image on a host the optimiser is not told about is shown as it is.
        <img src={post.coverUrl} alt={alt} fetchPriority="high" decoding="async" className="block h-auto w-full" />
      )}
    </figure>
  );
}

export default function ArticleView({
  post,
  related,
  preview = false,
}: {
  post: PostRecord;
  related: RelatedArticle[];
  /** In the console: no structured data, so a preview never feeds a crawler. */
  preview?: boolean;
}) {
  const rendered = renderMarkdown(asMarkdown(post.bodyMd));
  const section = sectionLabel(post);
  const author = bylineName(post);
  const updatedLater =
    post.contentUpdatedAt &&
    post.publishedAt &&
    new Date(post.contentUpdatedAt).getTime() > new Date(post.publishedAt).getTime() + 86_400_000 / 2;

  const trail = (
    <nav aria-label="Breadcrumb" className="post-chrome">
      <ol className="flex flex-wrap items-center gap-x-2 text-[0.75rem] uppercase tracking-[0.14em]">
        <li>
          <a className="inline-flex min-h-target items-center text-[color:var(--paper-soft)] hover:text-[color:var(--pin-ink)]" href={NEWS_PATH}>
            News
          </a>
        </li>
        {section ? (
          <>
            <li aria-hidden="true" className="text-[color:var(--paper-soft)]">
              /
            </li>
            <li>
              <a
                className="inline-flex min-h-target items-center text-[color:var(--pin-ink)] hover:underline"
                href={`${NEWS_PATH}?category=${encodeURIComponent(post.category)}`}
              >
                {section}
              </a>
            </li>
          </>
        ) : null}
      </ol>
    </nav>
  );

  return (
    <div className="post-sheet">
      {preview ? null : (
        <script
          type="application/ld+json"
          // Escaped by jsonLdScript: a "<" cannot close the tag.
          dangerouslySetInnerHTML={{ __html: jsonLdScript(postJsonLd(post, rendered)) }}
        />
      )}

      <article className={`${container} grid grid-cols-1 gap-x-14 pt-9 pb-14 sm:pt-12 sm:pb-18 lg:grid-cols-[13rem_minmax(0,46rem)] xl:grid-cols-[15rem_minmax(0,46rem)] xl:gap-x-20`}>
        <aside className="post-chrome hidden lg:block">
          {trail}
          {rendered.toc.length > 1 ? (
            <nav aria-label="On this page" className="sticky top-24 mt-10 flex flex-col gap-3 border-t border-[color:var(--paper-rule)] pt-5">
              <p className={label}>On this page</p>
              <Contents toc={rendered.toc} />
            </nav>
          ) : null}
        </aside>

        <div className="min-w-0">
          <div className="lg:hidden">{trail}</div>

          <header className="flex flex-col gap-5">
            <h1 className="max-w-[22ch] text-[length:clamp(2.1rem,5.4vw,3.4rem)] leading-[1.04] font-normal tracking-[-0.025em] text-balance">
              {post.title}
            </h1>
            {post.excerpt ? (
              <p className="max-w-[46ch] text-[1.1875rem] leading-[1.55] text-[color:var(--paper-soft)]">{post.excerpt}</p>
            ) : null}

            <dl className="mt-2 grid grid-cols-2 border-t border-[color:var(--paper-ink)] sm:grid-cols-4">
              <div className="flex flex-col gap-1 border-b border-[color:var(--paper-rule)] py-3.5 pr-4">
                <dt className={label}>{author ? 'Written by' : 'Published by'}</dt>
                <dd className="text-[0.938rem] leading-[1.4]">
                  {author ? (
                    post.authorUrl ? (
                      <a className="underline decoration-1 underline-offset-3 hover:text-[color:var(--pin-ink)]" href={post.authorUrl} rel="author noopener">
                        {author}
                      </a>
                    ) : (
                      author
                    )
                  ) : (
                    SITE_NAME
                  )}
                  {author && post.authorRole ? (
                    <span className="block text-[0.813rem] text-[color:var(--paper-soft)]">{post.authorRole}</span>
                  ) : null}
                </dd>
              </div>
              <div className="flex flex-col gap-1 border-b border-[color:var(--paper-rule)] py-3.5 pr-4">
                <dt className={label}>Published</dt>
                <dd className="text-[0.938rem] tabular-nums">{post.publishedAt ? <DateText iso={post.publishedAt} /> : 'Not yet'}</dd>
              </div>
              {updatedLater ? (
                <div className="flex flex-col gap-1 border-b border-[color:var(--paper-rule)] py-3.5 pr-4">
                  <dt className={label}>Updated</dt>
                  <dd className="text-[0.938rem] tabular-nums">
                    <DateText iso={post.contentUpdatedAt!} />
                  </dd>
                </div>
              ) : null}
              <div className="flex flex-col gap-1 border-b border-[color:var(--paper-rule)] py-3.5 pr-4">
                <dt className={label}>Reading time</dt>
                <dd className="text-[0.938rem] tabular-nums">
                  {rendered.readingMinutes} {rendered.readingMinutes === 1 ? 'minute' : 'minutes'}
                </dd>
              </div>
            </dl>
          </header>

          <Cover post={post} />

          {rendered.toc.length > 1 ? (
            <details className="faq post-chrome mt-8 border-y border-[color:var(--paper-rule)] lg:hidden">
              <summary className="flex min-h-target items-center justify-between gap-4 py-2 text-[0.938rem] font-medium">
                On this page
                <span className="plus text-[1.25rem] leading-none text-[color:var(--pin-ink)]" aria-hidden="true">
                  +
                </span>
              </summary>
              <nav aria-label="On this page" className="pb-4">
                <Contents toc={rendered.toc} />
              </nav>
            </details>
          ) : null}

          {post.answer ? (
            <section id="short-answer" aria-labelledby="short-answer-title" className={`${ruled} mt-10`}>
              <h2 id="short-answer-title" className={label}>
                In short
              </h2>
              <p className="mt-3 max-w-[60ch] text-[1.1875rem] leading-[1.6]">{post.answer}</p>
            </section>
          ) : null}

          {post.takeaways.length ? (
            <section id="key-takeaways" aria-labelledby="key-takeaways-title" className={`${ruled} mt-10`}>
              <h2 id="key-takeaways-title" className={sectionTitle}>
                Key takeaways
              </h2>
              <ul className="mt-3">
                {post.takeaways.map((item) => (
                  <li key={item} className="flex gap-3 border-b border-[color:var(--paper-rule)] py-3 text-[1.0625rem] leading-[1.55]">
                    <span className="mt-2.5 h-1.5 w-1.5 flex-none bg-orange" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <div
            className="post-body mt-10"
            // Rendered by src/lib/news/markdown.ts with raw HTML off and links
            // and images restricted by scheme: it can only hold what that emits.
            dangerouslySetInnerHTML={{ __html: rendered.html }}
          />

          {post.steps.length ? (
            <section aria-labelledby="steps-title" className={`${ruled} mt-14`}>
              <h2 id="steps-title" className={sectionTitle}>
                Step by step
              </h2>
              <ol className="mt-3">
                {post.steps.map((step, index) => (
                  <li
                    key={`${step.name}${index}`}
                    id={`step-${index + 1}`}
                    className="grid scroll-mt-24 grid-cols-[2.75rem_1fr] gap-x-2 border-b border-[color:var(--paper-rule)] py-4"
                  >
                    <span className="text-[1.75rem] leading-none font-light text-rust tabular-nums" aria-hidden="true">
                      {index + 1}
                    </span>
                    <div className="flex flex-col gap-1">
                      <p className="text-[1.0625rem] font-semibold">{step.name}</p>
                      <p className="text-base leading-[1.65] text-[color:var(--paper-soft)]">{step.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {post.faq.length ? (
            <section id="faq" aria-labelledby="faq-title" className={`${ruled} mt-14`}>
              <h2 id="faq-title" className={sectionTitle}>
                Questions
              </h2>
              <div className="mt-3">
                {post.faq.map((row) => (
                  <details key={row.q} className="faq border-b border-[color:var(--paper-rule)]">
                    <summary className="flex min-h-target items-center justify-between gap-4 py-3.5 text-[1.0625rem] font-medium">
                      {row.q}
                      <span className="plus flex-none text-[1.375rem] leading-none text-[color:var(--pin-ink)]" aria-hidden="true">
                        +
                      </span>
                    </summary>
                    <p className="max-w-[62ch] pb-5 text-base leading-[1.7] text-[color:var(--paper-soft)]">{row.a}</p>
                  </details>
                ))}
              </div>
            </section>
          ) : null}

          {post.sources.length ? (
            <section aria-labelledby="sources-title" className={`${ruled} mt-14`}>
              <h2 id="sources-title" className={sectionTitle}>
                Sources
              </h2>
              <ol className="mt-3">
                {post.sources.map((source, index) => (
                  <li key={source.url + index} className="grid grid-cols-[2rem_1fr] border-b border-[color:var(--paper-rule)] py-3 text-[0.969rem] leading-[1.55]">
                    <span className="text-[color:var(--paper-soft)] tabular-nums">{index + 1}.</span>
                    <span>
                      <a className="text-[color:var(--pin-ink)] underline decoration-1 underline-offset-3" href={source.url} rel="noopener">
                        {source.title}
                      </a>
                      {source.publisher ? <span className="text-[color:var(--paper-soft)]">, {source.publisher}</span> : null}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {post.tags.length ? (
            <div className="post-chrome mt-12 flex flex-wrap items-center gap-2">
              <span className={`${label} mr-1`}>Tagged</span>
              {post.tags.map((tag) => (
                <a
                  key={tag}
                  className="inline-flex min-h-target items-center border border-[color:var(--paper-rule)] px-3.5 text-[0.813rem] hover:border-[color:var(--paper-ink)]"
                  href={`${NEWS_PATH}?tag=${encodeURIComponent(tag)}`}
                >
                  {tag}
                </a>
              ))}
            </div>
          ) : null}

          {post.category === 'project_update' ? (
            <p className="mt-10 border-l-3 border-orange pl-5 text-[0.938rem] leading-[1.7] text-[color:var(--paper-soft)]">
              News items summarise progress. The record itself, with dated milestones, site photography and
              certificates, is published to each development&rsquo;s{' '}
              <a className="text-[color:var(--pin-ink)] underline" href="/passport">
                Project Passport™
              </a>
              .
            </p>
          ) : null}
        </div>
      </article>

      {related.length ? (
        <section aria-labelledby="keep-reading-title" className="post-chrome border-t border-[color:var(--paper-rule)] py-12 sm:py-14">
          <div className={`${container} grid grid-cols-1 gap-x-14 lg:grid-cols-[13rem_minmax(0,46rem)] xl:grid-cols-[15rem_minmax(0,46rem)] xl:gap-x-20`}>
            <h2 id="keep-reading-title" className={`${sectionTitle} mb-4 lg:mb-0`}>
              Keep reading
            </h2>
            <ul className="border-t border-[color:var(--paper-ink)]">
              {related.map((item) => (
                <li key={item.slug} className="border-b border-[color:var(--paper-rule)]">
                  <a className="group flex min-h-target items-baseline justify-between gap-6 py-4" href={articlePath(item.slug)}>
                    <span className="flex flex-col gap-1">
                      {item.category ? <span className={label}>{sectionLabel(item)}</span> : null}
                      <span className="text-[1.1875rem] leading-[1.3] group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
                        {item.title}
                      </span>
                    </span>
                    <span className="flex-none text-[0.875rem] text-[color:var(--paper-soft)] tabular-nums">
                      {Math.max(1, Math.round(item.words / 230))} min
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
    </div>
  );
}
