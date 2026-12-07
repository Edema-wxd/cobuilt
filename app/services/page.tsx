import type { Metadata } from 'next';
import CtaBand from '../../components/CtaBand';
import PageHero from '../../components/PageHero';
import ProcessGraphic from '../../components/ProcessGraphic';
import SiteLayout from '../../components/SiteLayout';
import {
  bodyCopy,
  cardBody,
  cardTitle,
  glyph,
  sectionHead,
  sectionLight,
  sectionMuted,
  titleLg,
  titleMd,
  uppercaseLink,
} from '../../components/sections';
import { btnWhite, btnOutlineOnDark, container, eyebrow } from '../../components/ui';
import { loadServiceCards } from './load-services';
import { serviceHref } from './services';

/**
 * Services index — `/services`.
 *
 * The client's services landing page copy: the hero, the service cards, the
 * "One Integrated Approach" graphic and the closing band. The cards list the
 * published services from the console, in its order, falling back to the
 * built-in four when the database cannot be reached (`./load-services.ts`);
 * the rest of the page is fixed copy.
 */

// Regenerated at most once a minute, so a service published, renamed or
// reordered in the console reaches this page within the minute.
export const revalidate = 60;

export const metadata: Metadata = {
  // `absolute`: the house name is already in this title.
  title: { absolute: 'Our Services | CoBuilt Investment Partners' },
  description:
    'Real estate development, investment, land acquisition and asset management from one integrated partner. Explore CoBuilt’s services.',
};

/** The integrated approach graphic: the four services as one lifecycle. */
const LIFECYCLE = [
  { title: 'Land', caption: 'Secure the land' },
  { title: 'Investment', caption: 'Fund and partner' },
  { title: 'Development', caption: 'Design and build' },
  { title: 'Management', caption: 'Operate and protect' },
];

/** Card columns from `md` up, so four cards sit two by two rather than three and one. */
const CARD_COLUMNS: Record<number, string> = {
  1: 'md:grid-cols-1',
  2: 'md:grid-cols-2',
  4: 'md:grid-cols-2 xl:grid-cols-4',
};

export default async function Services() {
  const services = await loadServiceCards();

  return (
    <SiteLayout current="/services">
      <main>
        <PageHero
          eyebrow="Our services"
          title={
            <>
              Creating Value Across the <em>Real Estate Lifecycle</em>
            </>
          }
          standfirst="CoBuilt Investment Partners is an integrated real estate development and investment company. From land to long-term management, every decision we make today is meant to improve the quality, sustainability and value of what we build tomorrow."
          actions={
            <>
              <a className={btnWhite} href="/projects">
                Explore Our Projects
              </a>
              <a className={btnOutlineOnDark} href="/contact#enquiry">
                Contact Our Team
              </a>
            </>
          }
        />

        <section className={sectionLight} aria-labelledby="services-title">
          <div className={container}>
            <div className={`${sectionHead} mb-8 max-w-165 sm:mb-11`}>
              <p className={eyebrow}>What we do</p>
              <h2 className={titleLg} id="services-title">
                Explore Our Services
              </h2>
            </div>

            {/*
              Each card draws its own right and bottom rule. The landing page's
              1px gap over a grey ground would show a short last row's empty
              cells as a grey block, and the number of services is the console's.
            */}
            <div
              className={`reveal grid grid-cols-1 border-t border-l border-zinc-300 sm:grid-cols-2 ${CARD_COLUMNS[services.length] ?? 'md:grid-cols-3'}`}
            >
              {services.map((service) => (
                <article
                  key={service.slug}
                  className={`flex flex-col gap-3 border-r border-b border-zinc-300 p-6 sm:p-8.5 ${service.informational ? 'bg-zinc-50' : 'bg-white'}`}
                >
                  <span
                    className={`${glyph} ${service.informational ? 'text-zinc-500' : 'text-orange'}`}
                    aria-hidden="true"
                  >
                    ◈
                  </span>
                  <h3 className={`${cardTitle} tracking-[0.16em]`}>{service.title}</h3>
                  <p className={cardBody}>{service.summary}</p>
                  {service.informational ? (
                    <p className="mt-1.5 self-start border border-zinc-400 px-2.5 py-1.5 text-[0.656rem] font-bold tracking-[0.16em] text-zinc-700 uppercase">
                      Informational
                    </p>
                  ) : null}
                  <a
                    className={`${uppercaseLink} mt-auto inline-flex min-h-target items-center self-start pt-2 text-[0.719rem]`}
                    href={serviceHref(service.slug)}
                  >
                    {service.informational
                      ? 'Read the position →'
                      : `${service.cardAction || 'Learn more'} →`}
                  </a>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className={sectionMuted} aria-labelledby="approach-title">
          <div className={container}>
            <div className={`${sectionHead} mb-8 max-w-180 sm:mb-11`}>
              <p className={eyebrow}>Integrated approach</p>
              <h2 className={titleMd} id="approach-title">
                One Integrated Approach. Lasting Value.
              </h2>
              <p className={bodyCopy}>
                Our four core services are connected by a shared commitment to creating and
                preserving real estate value. Because we bring together land, investment, development
                and management, we consider a property’s future performance, sustainability and
                contribution to the community, not just its immediate potential.
              </p>
            </div>
            <ProcessGraphic steps={LIFECYCLE} caption="One shared commitment: lasting real estate value" />
          </div>
        </section>

        <CtaBand
          title="Let’s Build Something That Lasts."
          body="Whether you are looking for an exceptional property, a development partnership, help unlocking your land or better performance from an existing asset, we would welcome the chance to discuss your objectives."
          actions={[
            { label: 'Explore Our Projects', href: '/projects' },
            { label: 'Partner With Us', href: '/contact?type=partnership#enquiry' },
            { label: 'Contact Our Team', href: '/contact#enquiry' },
          ]}
          notice
        />
      </main>
    </SiteLayout>
  );
}
