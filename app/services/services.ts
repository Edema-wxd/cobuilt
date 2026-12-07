import { servicePageOf, type ServicePage } from '@/lib/servicePage';

/**
 * The four services, in the client's final copy (Services section website
 * content, 2026): Real Estate Development, Real Estate Investment & Strategic
 * Partnerships, Land Acquisition, Land Banking & Land Development, and
 * Facilities, Property & Asset Management.
 *
 * Services are managed in the admin console and stored in the `services`
 * table. db/migrations/0023_four_services.sql writes exactly this copy and
 * unpublishes the six earlier disciplines. This module is the fallback the
 * pages render when the database cannot be reached, including during a build
 * with none configured, so editing it does not change the live site: edit the
 * service in the console instead. See `./load-services.ts`.
 */

export interface ServiceStepCopy {
  title: string;
  /** The short label under the step in the process graphic. */
  caption: string;
  /** The longer description in the list under the graphic; blank for none. */
  body: string;
}

export interface Service {
  slug: string;
  title: string;
  /** The card line on the landing page and the services index. */
  summary: string;
  /** The page's standfirst. */
  standfirst: string;
  /** Opening paragraphs on the detail page. */
  body: string[];
  /** What the service covers ("What We Do"), each entry "Label: text". */
  covers: string[];
  /** What a client is handed, in documents rather than adjectives. */
  deliverables: string[];
  /** Who typically engages CoBuilt for this. */
  suitedTo: string[];
  process: ServiceStepCopy[];
  /** "Why choose CoBuilt", each a title and a sentence. */
  benefits: ServiceStepCopy[];
  /** Informational only: no investment is offered or solicited. */
  informational?: boolean;
  /** Headings, buttons and closing copy (src/lib/servicePage.ts). */
  page: ServicePage;
}

const step = (title: string, caption: string, body = ''): ServiceStepCopy => ({ title, caption, body });
const benefit = (title: string, body: string): ServiceStepCopy => ({ title, caption: '', body });

/** The button destinations the copy document asks for. */
const ACTION = {
  projects: (label = 'Explore Our Projects') => ({ label, href: '/projects' }),
  partner: () => ({ label: 'Partner With Us', href: '/contact?type=partnership#enquiry' }),
  contact: (label = 'Contact Our Team') => ({ label, href: '/contact#enquiry' }),
};

export const SERVICES: Service[] = [
  {
    slug: 'real-estate-development',
    title: 'Real Estate Development',
    summary:
      'Residential, commercial and mixed-use properties built on quality, sustainability and smart technology.',
    standfirst:
      'Residential, commercial and mixed-use properties that combine architectural quality, sound construction, sustainability and modern technology.',
    body: [
      'A great property is defined by how well it serves the people who use it, how efficiently it performs and how well it holds its value. We start with careful research and a clear view of market needs, then coordinate design, engineering, materials and construction so that every decision supports the finished property and its future occupants.',
      'Buying a property is a major financial and personal commitment, and we plan and deliver with that responsibility in mind. We build for the future, considering how our properties will perform long after construction is complete.',
    ],
    covers: [
      'Residential: Apartments and penthouses, detached and semi-detached homes, townhouses, multi-family developments, gated estates and integrated communities.',
      'Commercial: Offices, retail and flexible business spaces designed around operations, accessibility and future adaptability.',
      'Mixed-use: Residential, commercial, retail and lifestyle functions planned as one connected environment.',
      'Sustainable: Climate-responsive design, natural light and ventilation, energy- and water-efficient systems, responsible materials and renewable energy where suitable.',
      'Smart and technology-enabled: Smart home systems, access control, energy monitoring and remote management, supported by Building Information Modelling (BIM) and digital project tools.',
      'Redevelopment and repositioning: Refurbishing, modernising and repositioning existing assets to improve performance and value.',
    ],
    deliverables: [],
    suitedTo: [],
    process: [
      step(
        'Plan',
        'Due diligence',
        'Identify opportunities, run legal, technical, environmental and commercial due diligence, and test feasibility and financial viability.',
      ),
      step(
        'Design',
        'Approvals',
        'Work with qualified architects, engineers and specialist consultants on coordinated designs, then secure planning, building and statutory approvals.',
      ),
      step(
        'Build',
        'Construction',
        'Procure contractors and suppliers through structured processes, and monitor progress, workmanship, cost, safety and compliance.',
      ),
      step('Verify', 'Commissioning', 'Inspect, test and commission building systems before completion.'),
      step(
        'Handover',
        'Sales, support',
        'Manage sales, documentation, warranties, defects and the transition to occupancy.',
      ),
    ],
    benefits: [
      benefit('Designed around people', 'Comfort, privacy, convenience and everyday function come first.'),
      benefit(
        'Quality built in',
        'Quality checks run through design, procurement, construction, testing and handover.',
      ),
      benefit(
        'Sustainable ownership',
        'We plan for energy use, maintenance and operating costs from the start.',
      ),
      benefit(
        'Technical excellence',
        'Architecture, engineering, construction and commercial expertise work as one team.',
      ),
      benefit(
        'Innovation with purpose',
        'We adopt technology only where it improves security, efficiency or building performance.',
      ),
      benefit(
        'Transparent development',
        'Clear communication, documented processes and structured reporting throughout.',
      ),
    ],
    page: servicePageOf({
      headline: 'Developing Exceptional Spaces. Creating Enduring Value.',
      cardAction: 'Explore Real Estate Development',
      relatedSummary: 'Thoughtfully designed residential, commercial and mixed-use properties.',
      heroActions: [ACTION.projects('Explore Our Developments'), ACTION.contact('Speak to Our Team')],
      overviewTitle: 'More Than Buildings. Places Built for Life.',
      scopeTitle: 'What We Do',
      processTitle: 'From Opportunity to Occupancy',
      processIntro: 'Strategic planning, technical expertise and commercial discipline at every stage.',
      processCaption: 'Project Passport™: milestone visibility at every stage',
      benefitsTitle: 'Why Choose CoBuilt?',
      passportNote:
        'Project Passport™ gives authorised stakeholders structured visibility into development milestones, progress updates, verified documentation and quality information. Making relevant project information easier to access strengthens confidence and accountability throughout the journey.',
      projectsTitle: 'Discover the Places We Are Creating',
      projectsBody:
        'See how thoughtful design, construction quality and responsible development come together across our portfolio: Completed Developments, Ongoing Developments and Upcoming Developments.',
      ctaTitle: 'Your Next Property Should Be More Than an Address.',
      ctaBody:
        'Whether you are looking for your next home, a commercial property or a future development opportunity, we would welcome the chance to discuss your requirements. Discover properties developed with purpose, managed with care and built around long-term value.',
      ctaActions: [ACTION.projects('Explore Our Properties'), ACTION.contact()],
    }),
  },
  {
    slug: 'real-estate-investment',
    title: 'Real Estate Investment & Strategic Partnerships',
    summary:
      'Disciplined research, due diligence and responsible capital for sustainable long-term value.',
    standfirst:
      'We identify and evaluate real estate opportunities through disciplined research, comprehensive due diligence and financial analysis, then deploy capital responsibly to create assets that deliver sustainable long-term value.',
    body: [
      'Good real estate investment starts with understanding. Before committing capital, we combine market research, rigorous due diligence and financial analysis, so each opportunity is judged on its fundamentals and its long-term potential.',
      'Because we also develop, build and manage property, we assess opportunities with a practical view of how they will be delivered and how they will perform once complete.',
    ],
    covers: [
      'Direct investment: We invest directly in real estate opportunities that we have researched and evaluated thoroughly.',
      'Strategic partnerships: We collaborate with partners through appropriately structured agreements that align objectives, responsibilities and governance.',
      'Opportunity evaluation: Research, due diligence and financial analysis inform every investment decision.',
      'Responsible capital deployment: We commit capital with a clear understanding of risks, requirements and long-term value.',
    ],
    deliverables: [],
    suitedTo: [],
    process: [
      step('Research', 'Market, location'),
      step('Diligence', 'Legal, technical'),
      step('Structure', 'Direct or partnered'),
      step('Deploy', 'Responsible capital'),
    ],
    benefits: [
      benefit('Disciplined research', 'Decisions rest on evidence, not assumptions.'),
      benefit(
        'Comprehensive due diligence',
        'Legal, technical, environmental and commercial risks are examined before we commit.',
      ),
      benefit(
        'Lifecycle insight',
        'Our development and management experience informs how we assess each opportunity.',
      ),
      benefit(
        'Aligned partnerships',
        'Clear structures and governance keep every party working toward the same goal.',
      ),
    ],
    page: servicePageOf({
      headline: 'Strategic Opportunities. Responsible Investment. Sustainable Growth.',
      cardAction: 'Explore Real Estate Investment',
      relatedSummary: 'Responsible investment and collaboration built on disciplined analysis.',
      heroActions: [ACTION.partner(), ACTION.contact()],
      overviewTitle: 'Investment With Discipline and Purpose',
      scopeTitle: 'What We Do',
      processTitle: 'From Opportunity to Investment',
      processCaption: 'Disciplined analysis at every stage',
      benefitsTitle: 'Why Partner With CoBuilt?',
      ctaTitle: 'Let’s Explore the Opportunity Together.',
      ctaBody:
        'If you are considering a real estate investment or a strategic partnership, we would welcome a conversation about your objectives and how we might work together.',
      ctaActions: [ACTION.partner(), ACTION.contact()],
    }),
  },
  {
    slug: 'land-development',
    title: 'Land Acquisition, Land Banking & Land Development',
    summary: 'Strategic land, master-planned and made development-ready.',
    standfirst:
      'We identify, acquire and develop strategically positioned land that can support residential, commercial and integrated community developments.',
    body: [
      'Every great development begins with the right land. Through responsible acquisition, comprehensive due diligence, master planning and infrastructure development, we transform land into functional, development-ready and valuable real estate assets.',
    ],
    covers: [
      'Land acquisition: We identify and acquire strategically positioned land after careful assessment of location, ownership and development potential.',
      'Land banking: We hold well-located land for future development, with its long-term potential in view.',
      'Land development: We prepare land through master planning and infrastructure development, ready for residential, commercial and integrated community projects.',
    ],
    deliverables: [],
    suitedTo: [],
    process: [
      step('Identify', 'Strategic land'),
      step('Diligence', 'Title, risk'),
      step('Acquire', 'Responsibly'),
      step('Plan', 'Master plan'),
      step('Prepare', 'Infrastructure'),
    ],
    benefits: [
      benefit('Strategic selection', 'We look for land with real potential, not just availability.'),
      benefit(
        'Thorough due diligence',
        'Ownership, constraints and material risks are understood before we commit.',
      ),
      benefit('Master planning', 'Land is planned as a whole, with infrastructure and future use in mind.'),
      benefit(
        'Development expertise',
        'Our experience across the real estate lifecycle shapes every land decision.',
      ),
    ],
    page: servicePageOf({
      headline: 'Unlocking the Potential of Land.',
      cardAction: 'Explore Land Development',
      relatedSummary: 'Unlocking the potential of strategically located land.',
      heroActions: [ACTION.partner(), ACTION.contact('Speak to Our Team')],
      overviewTitle: 'From Raw Land to Development-Ready Asset',
      scopeTitle: 'What We Do',
      processTitle: 'From Land to Opportunity',
      processCaption: 'Development-ready land',
      benefitsTitle: 'Why Work With CoBuilt?',
      ctaTitle: 'Let’s Unlock the Potential of Your Land.',
      ctaBody:
        'If you own land, are looking to acquire it, or want to explore a development partnership, we would welcome a conversation about what it could become.',
      ctaActions: [ACTION.partner(), ACTION.contact()],
    }),
  },
  {
    slug: 'property-asset-management',
    title: 'Facilities, Property & Asset Management',
    summary: 'Preventive maintenance, transparent costs and long-term value protection.',
    standfirst:
      'We manage properties so they keep performing, keep their value and keep their occupants satisfied long after construction ends.',
    body: [
      'We believe a property’s success should be measured not only by its quality at completion but also by how well it performs throughout its operational life. Our management approach protects that performance, and the value that comes with it.',
    ],
    covers: [
      'Preventive maintenance: Planned upkeep that addresses issues early and extends the life of buildings and systems.',
      'Transparent operating costs: Clear, documented reporting so owners understand what a property costs to run.',
      'Responsible energy management: Practical measures to monitor and reduce energy consumption.',
      'Occupant satisfaction: Responsive service that keeps residents and tenants comfortable and confident.',
      'Long-term asset preservation: Decisions that protect condition, performance and value over time.',
    ],
    deliverables: [],
    suitedTo: [],
    process: [
      step('Maintain', 'Preventive care'),
      step('Optimise', 'Energy use'),
      step('Report', 'Clear costs'),
      step('Preserve', 'Long-term value'),
    ],
    benefits: [
      benefit(
        'Built-in knowledge',
        'We understand how properties are designed and constructed, which helps us manage them well.',
      ),
      benefit('Cost clarity', 'Operating costs are reported openly, with no surprises.'),
      benefit('Efficiency focus', 'Energy and resource use are managed responsibly.'),
      benefit(
        'Long-term view',
        'We manage for how a property performs in years to come, not only today.',
      ),
    ],
    page: servicePageOf({
      headline: 'Protecting Value Beyond Completion.',
      cardAction: 'Explore Property & Asset Management',
      relatedSummary: 'Protecting the performance and value of completed properties.',
      heroActions: [ACTION.contact(), ACTION.partner()],
      overviewTitle: 'Performance Over the Life of a Property',
      scopeTitle: 'Our Approach',
      processTitle: 'Managing Value Over Time',
      processCaption: 'Occupant satisfaction at the centre of every decision',
      benefitsTitle: 'Why Choose CoBuilt?',
      ctaTitle: 'Let’s Improve the Performance of Your Property.',
      ctaBody:
        'Whether you own, invest in or occupy a property, we would welcome a conversation about protecting its performance and value.',
      ctaActions: [ACTION.contact(), ACTION.partner()],
    }),
  },
];

/** SEO fields from the copy document, by slug: the console's page title and search description. */
export const SERVICE_SEO: Record<string, { metaTitle: string; metaDescription: string }> = {
  'real-estate-development': {
    metaTitle: 'Real Estate Development | CoBuilt Investment Partners',
    metaDescription:
      'Residential, commercial and mixed-use developments built on quality, sustainability and smart technology. Explore CoBuilt’s developments.',
  },
  'real-estate-investment': {
    metaTitle: 'Real Estate Investment & Partnerships | CoBuilt',
    metaDescription:
      'Disciplined research, due diligence and responsible capital deployment through direct investment and strategic partnerships.',
  },
  'land-development': {
    metaTitle: 'Land Acquisition & Development | CoBuilt',
    metaDescription:
      'Strategic land acquisition, land banking and land development, from due diligence and master planning to infrastructure.',
  },
  'property-asset-management': {
    metaTitle: 'Facilities & Asset Management | CoBuilt',
    metaDescription:
      'Preventive maintenance, transparent operating costs and responsible energy management to protect property value over time.',
  },
};

export function findService(slug: string): Service | undefined {
  return SERVICES.find((service) => service.slug === slug);
}

/** `/services/[slug]` links on the landing page, the services index and the service pages. */
export function serviceHref(slug: string): string {
  return `/services/${slug}`;
}
