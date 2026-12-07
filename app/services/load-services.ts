import { cache } from 'react';
import type { ServiceProject, ServiceStep } from '@/lib/repositories/services';
import { SERVICES, SERVICE_SEO, findService, type Service } from './services';

/**
 * Server-side data for `/services` and `/services/[slug]`.
 *
 * Services are managed in the console and read from PostgreSQL. The static
 * copy in `./services.ts` is the fallback: when the database cannot be reached
 * — including during a build with none configured — the pages render the four
 * built-in services rather than failing, and the next revalidation picks up
 * the database. The same posture as `app/home-projects.ts`.
 *
 * Reads the repository directly rather than `/api/services` over HTTP, so the
 * pages see exactly what the API returns, in one round trip.
 */

export type { ServiceProject, ServiceStep };

/** A service with everything its page shows. */
export interface ServiceContent extends Service {
  process: ServiceStep[];
  benefits: ServiceStep[];
  metaTitle: string | null;
  metaDescription: string | null;
}

/** The services index card and the Related Services grid. */
export type ServiceCard = Pick<Service, 'slug' | 'title' | 'summary' | 'informational'> & {
  /** The card's button label; blank for the page's own. */
  cardAction: string;
  /** The line under Related Services; blank for the summary. */
  relatedSummary: string;
};

export interface ServicePageData {
  service: ServiceContent;
  caseStudies: ServiceProject[];
  relatedProjects: ServiceProject[];
  /** Every other published service, in display order. */
  others: ServiceCard[];
}

function toCard({ slug, title, summary, informational, cardAction, relatedSummary }: ServiceCard): ServiceCard {
  return { slug, title, summary, informational, cardAction, relatedSummary };
}

/** A built-in service as a card. */
function staticCard(service: Service): ServiceCard {
  return toCard({
    ...service,
    cardAction: service.page.cardAction,
    relatedSummary: service.page.relatedSummary,
  });
}

async function warnUnavailable(error: unknown): Promise<void> {
  const { logger } = await import('@/lib/logger');
  logger.warn('Services unavailable; showing the built-in copy', {
    error: error instanceof Error ? error.message : String(error),
  });
}

/** Published services in display order, for the index. */
export const loadServiceCards = cache(async (): Promise<ServiceCard[]> => {
  try {
    const repo = await import('@/lib/repositories/services');
    return (await repo.listPublished()).map(toCard);
  } catch (error) {
    await warnUnavailable(error);
    return SERVICES.map(staticCard);
  }
});

/**
 * A published service's page, or null for a slug with no published service.
 * `cache` lets the page, its metadata and its share image share one load.
 */
export const loadServicePage = cache(async (slug: string): Promise<ServicePageData | null> => {
  try {
    const repo = await import('@/lib/repositories/services');
    const service = await repo.findPublishedBySlug(slug);
    if (!service) return null;

    const [projects, cards] = await Promise.all([
      repo.publishedProjectsFor(service.id),
      repo.listPublished(),
    ]);

    return {
      service: {
        slug: service.slug,
        title: service.title,
        summary: service.summary,
        standfirst: service.standfirst,
        body: service.body,
        covers: service.covers,
        deliverables: service.deliverables,
        suitedTo: service.suitedTo,
        informational: service.informational,
        process: service.process,
        benefits: service.benefits,
        metaTitle: service.seo.metaTitle,
        metaDescription: service.seo.metaDescription,
        page: service.page,
      },
      ...projects,
      others: cards.filter((card) => card.slug !== service.slug).map(toCard),
    };
  } catch (error) {
    await warnUnavailable(error);
    const service = findService(slug);
    if (!service) return null;
    return {
      service: {
        ...service,
        informational: service.informational ?? false,
        metaTitle: SERVICE_SEO[slug]?.metaTitle ?? null,
        metaDescription: SERVICE_SEO[slug]?.metaDescription ?? null,
      },
      caseStudies: [],
      relatedProjects: [],
      others: SERVICES.filter((item) => item.slug !== slug).map(staticCard),
    };
  }
});

/** Slugs to prerender at build time: the database's, or the built-in four without one. */
export async function serviceSlugs(): Promise<Array<{ slug: string }>> {
  return (await loadServiceCards()).map(({ slug }) => ({ slug }));
}
