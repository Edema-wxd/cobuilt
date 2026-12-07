/**
 * Shared site chrome data.
 *
 * Navigation hrefs are root-absolute (`/projects`, not `projects`) so the same
 * header works on the landing page and on the standalone pages beneath it.
 * Every header link resolves to a page of its own; the pages that once pointed
 * at a homepage anchor now exist. See docs/decisions.md §2.13.
 */

export const PHONE = '+234 700 262 8458';
export const PHONE_HREF = 'tel:+2347002628458';
export const EMAIL = 'hello@cobuiltpartners.com';
/** The same line as `PHONE`, in the digits-only form wa.me requires. */
export const WHATSAPP_HREF = 'https://wa.me/2347002628458';

/**
 * CoBuilt's own social accounts, as the client confirmed them. One place, so
 * the header and footer cannot drift apart. LinkedIn is not
 * listed: the company page is not confirmed.
 */
export interface SocialLink {
  label: string;
  handle: string;
  href: string;
}

export const SOCIAL_LINKS: SocialLink[] = [
  { label: 'Instagram', handle: '@cobuiltpartners', href: 'https://www.instagram.com/cobuiltpartners' },
  { label: 'X', handle: '@CobuiltPartners', href: 'https://x.com/CobuiltPartners' },
  { label: 'TikTok', handle: '@cobuiltpartners', href: 'https://www.tiktok.com/@cobuiltpartners' },
  { label: 'YouTube', handle: '@cobuiltpartners', href: 'https://www.youtube.com/@cobuiltpartners' },
];

/**
 * The Investor Portal (Phase 2). The homepage carries a section that says what
 * it will be, and the header and footer link to that section. The portal's own
 * sign-in does not exist yet, so `loginHref` is null and the section's sign-in
 * button renders disabled, marked "coming soon". Set it once the portal is
 * live and licensed; nothing else needs to change. Until then every investor
 * path still resolves to "Register your interest" (docs/design-handover.md §1).
 */
export const INVESTOR_PORTAL: { sectionHref: string; loginHref: string | null } = {
  sectionHref: '/#investor-portal',
  loginHref: null,
};

export const ADDRESS_LINES = [
  '27 Apex Drive, TechZone District',
  'Victoria Heights, Lagos',
  'Mon–Fri, 08:00–17:00 WAT',
];

/**
 * Where the contact page's map puts its marker. Null until CoBuilt supplies
 * a confirmed position for the office: the address above does not geocode,
 * and a pin in the wrong place sends visitors to the wrong building. While it
 * is null the map is simply not shown. See docs/decisions.md §2.17.
 */
export const OFFICE_LOCATION: { lat: number; lng: number } | null = null;

export interface NavItem {
  label: string;
  href: string;
}

/**
 * The header navigation: the spec's nine top-level items. Eight are links;
 * Contact is the orange "Discuss your project" button beside them, which goes
 * to /contact, so it is not repeated as a ninth link. Media is the media
 * centre (/media); it stays marked as current on /news and the article pages.
 *
 * Eight links fit inline from 1081px, the `lg` breakpoint, with room left
 * between the logo and the nav: measured at 1081px and 1181px, where the type
 * steps up. A further item would leave about 40px there. See
 * docs/decisions.md §2.22.
 */
export const NAV: NavItem[] = [
  { label: 'Home', href: '/' },
  { label: 'About', href: '/about' },
  { label: 'Leadership', href: '/leadership' },
  { label: 'Services', href: '/services' },
  { label: 'Projects', href: '/projects' },
  { label: 'Passport™', href: '/passport' },
  { label: 'Media', href: '/media' },
  { label: 'Careers', href: '/careers' },
];

export interface FooterItem {
  label: string;
  /** Omitted while the page behind the entry does not exist yet. */
  href?: string;
  /** Renders as a button that reopens the cookie preferences panel. */
  action?: 'cookie-preferences';
}

export const FOOTER_COLUMNS: Array<{ head: string; items: FooterItem[] }> = [
  {
    head: 'Company',
    items: [
      { label: 'About', href: '/about' },
      { label: 'Leadership', href: '/leadership' },
      { label: 'Governance' },
      { label: 'Careers', href: '/careers' },
      { label: 'Investor Portal', href: INVESTOR_PORTAL.sectionHref },
    ],
  },
  {
    head: 'Projects',
    items: [
      { label: 'Past projects', href: '/projects?status=completed' },
      { label: 'Ongoing projects', href: '/projects?status=ongoing' },
      { label: 'Future projects', href: '/projects?status=future' },
      { label: 'Project Passport™', href: '/passport' },
    ],
  },
  {
    head: 'Resources',
    items: [
      { label: 'News & insights', href: '/news' },
      { label: 'News RSS feed', href: '/news/rss.xml' },
      { label: 'Video library', href: '/videos' },
      { label: 'Image gallery', href: '/gallery' },
      { label: 'Downloads', href: '/resources' },
      { label: 'FAQs', href: '/faqs' },
    ],
  },
  {
    head: 'Legal',
    items: [
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Terms & Conditions', href: '/terms' },
      { label: 'Cookie Policy', href: '/cookies' },
      { label: 'Accessibility Statement', href: '/accessibility' },
      { label: 'Cookie preferences', action: 'cookie-preferences' },
    ],
  },
];

/**
 * Where a Project Passport™ link goes.
 *
 * The per-project record at `/projects/[slug]/passport`, which is the page the
 * brief rests on. Until it was built this resolved to the passport summary
 * band on the project page so that no Passport link 404'd; that stopgap is
 * gone. `/passport` — the page that explains what a Passport is — is a
 * different thing, and is where the nav and footer entries point.
 */
export function passportHref(slug: string): string {
  return `/projects/${slug}/passport`;
}
