/**
 * A service page's own copy beyond its title, summary and lists: the hero
 * headline, section headings, button sets, the process graphic's caption, the
 * Project Passport™ callout and the closing band. Stored as one JSONB document
 * (`services.page`, db/migrations/0023) and validated by `servicePage` in
 * src/lib/schemas/services.ts.
 *
 * Kept apart from the schema so the public pages and the console can use the
 * type and the defaults without bundling Zod. Every text field is optional in
 * effect: blank means "use the page's built-in wording", so a service written
 * before these fields existed renders as it did.
 */

export interface ServiceAction {
  label: string;
  /** A path on this site, such as /contact?type=partnership#enquiry. */
  href: string;
}

export interface ServicePage {
  /** The hero headline. Blank shows the service's title. */
  headline: string;
  /** The card's button on /services, e.g. "Explore Land Development". */
  cardAction: string;
  /** The line shown when another service lists this one under Related Services. */
  relatedSummary: string;
  /** The hero's buttons. None shows "Discuss your project" and "See the work". */
  heroActions: ServiceAction[];
  overviewTitle: string;
  /** Heading over the scope list ("What We Do"). */
  scopeTitle: string;
  processTitle: string;
  processIntro: string;
  /** The bar under the process graphic. */
  processCaption: string;
  benefitsTitle: string;
  /** Shown under the benefits as "Confidence Through Project Passport™". */
  passportNote: string;
  /** With a title, the projects band shows even before projects are chosen. */
  projectsTitle: string;
  projectsBody: string;
  ctaTitle: string;
  ctaBody: string;
  /** The closing band's buttons. None shows "Discuss your project" and "Register your interest". */
  ctaActions: ServiceAction[];
}

export const EMPTY_SERVICE_PAGE: ServicePage = {
  headline: '',
  cardAction: '',
  relatedSummary: '',
  heroActions: [],
  overviewTitle: '',
  scopeTitle: '',
  processTitle: '',
  processIntro: '',
  processCaption: '',
  benefitsTitle: '',
  passportNote: '',
  projectsTitle: '',
  projectsBody: '',
  ctaTitle: '',
  ctaBody: '',
  ctaActions: [],
};

/** A page document with every field present, from a partial one. */
export function servicePageOf(partial: Partial<ServicePage> = {}): ServicePage {
  return { ...EMPTY_SERVICE_PAGE, ...partial };
}

/**
 * Splits a list entry written as "Label: text" into its label and text, so
 * "Residential: Apartments and penthouses…" shows its label in bold. An entry
 * with no short label before a colon is all text.
 */
export function labelled(item: string): { label: string | null; text: string } {
  const match = /^([^:]{1,60}):\s+(.+)$/s.exec(item);
  return match ? { label: match[1]!.trim(), text: match[2]!.trim() } : { label: null, text: item };
}

/** "Label | /path" per line, as the console edits a button set. */
export function actionsToText(actions: readonly ServiceAction[]): string {
  return actions.map((action) => `${action.label} | ${action.href}`).join('\n');
}

export function actionsFromText(text: string): ServiceAction[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const bar = line.lastIndexOf('|');
      return bar === -1
        ? { label: line, href: '' }
        : { label: line.slice(0, bar).trim(), href: line.slice(bar + 1).trim() };
    });
}
