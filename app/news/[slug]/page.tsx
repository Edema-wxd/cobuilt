import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import ArticleView from '../../../components/news/ArticleView';
import CtaBand from '../../../components/CtaBand';
import PageHero from '../../../components/PageHero';
import SiteLayout from '../../../components/SiteLayout';
import { bodyCopy } from '../../../components/sections';
import { btnOutline, container } from '../../../components/ui';
import { postMetadata } from '@/lib/news/seo';
import { loadArticle } from './load-article';

/**
 * An article: `/news/[slug]` (docs/news-publishing.md).
 *
 * Rendered on the server from Markdown, on the paper reading surface, with
 * its own head tags and JSON-LD. The status is real: a renamed article's old
 * address answers 308, and a draft, a scheduled article or an unknown address
 * answers 404 (load-article.ts decides before anything streams).
 *
 * A checkout with no database still renders: a failed read shows the
 * "couldn't be loaded" state rather than a 500.
 */

interface PageProps {
  params: Promise<{ slug: string }>;
}

/** Regenerated at most once a minute, and at once when the console saves. */
export const revalidate = 60;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await loadArticle(slug);
  if (result.kind !== 'found') {
    return { title: { absolute: 'Article · CoBuilt Investment Partners' }, robots: { index: false } };
  }
  return postMetadata(result.post);
}

export default async function Page({ params }: PageProps) {
  const { slug } = await params;
  const result = await loadArticle(slug);

  if (result.kind === 'not-found') notFound();
  if (result.kind === 'moved') permanentRedirect(`/news/${result.slug}`);

  if (result.kind === 'unavailable') {
    return (
      <SiteLayout current="/media">
        <main>
          <PageHero
            eyebrow="News"
            title="This article couldn’t be loaded"
            standfirst="The article store did not answer. This is on our side, not yours. Try again shortly, or browse the rest of the news."
            trail={[
              { label: 'Home', href: '/' },
              { label: 'News', href: '/news' },
              { label: 'Article' },
            ]}
          />
          <section className="bg-white py-13 sm:py-18">
            <div className={`${container} flex flex-col items-start gap-5`}>
              <p className={bodyCopy}>If this keeps happening, tell us.</p>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:gap-3">
                <a className={btnOutline} href="/news">
                  All news
                </a>
                <a className={btnOutline} href="/contact">
                  Report it
                </a>
              </div>
            </div>
          </section>
        </main>
      </SiteLayout>
    );
  }

  return (
    <SiteLayout current="/media">
      <main>
        <ArticleView post={result.post} related={result.related} />
        <div className="post-chrome">
          <CtaBand
            eyebrow="Follow the work"
            title="Updates as the developments progress"
            body="Project updates, company news and Project Passport™ notifications, by email. Or talk to the team about a project of your own."
            actions={[
              { label: 'Register your interest', href: '/#register' },
              { label: 'All news', href: '/news' },
              { label: 'Discuss your project', href: '/contact' },
            ]}
          />
        </div>
      </main>
    </SiteLayout>
  );
}
