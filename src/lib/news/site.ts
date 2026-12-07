/**
 * The per-site values the articles' metadata, structured data and feeds use.
 * No imports, so the browser bundle (the editor's previews) reads them too.
 */

function origin(): string {
  const configured = process.env.NEXT_PUBLIC_WEBSITE_URL;
  try {
    if (configured) return new URL(configured).origin;
  } catch {
    // fall through
  }
  return 'https://www.cobuiltpartners.com';
}

export const SITE_ORIGIN = origin();
export const SITE_HOST = new URL(SITE_ORIGIN).hostname.replace(/^www\./, '');
export const SITE_NAME = 'CoBuilt Investment Partners';
export const LANGUAGE = 'en-NG';
export const OG_LOCALE = 'en_NG';
export const TIME_ZONE = 'Africa/Lagos';
export const LOGO_PATH = '/favicon.svg';

/** The section's public path, its name in navigation and metadata, and its description. */
export const NEWS_PATH = '/news';
export const NEWS_NAME = 'News & insights';
export const NEWS_DESCRIPTION =
  'Project updates, press releases and insight on building and investing in Nigerian real estate, from the CoBuilt Investment Partners team.';

export function articlePath(slug: string): string {
  return `${NEWS_PATH}/${slug}`;
}

export function articleUrl(slug: string): string {
  return `${SITE_ORIGIN}${articlePath(slug)}`;
}

/** A site path made absolute; an absolute URL is returned as it is. */
export function absoluteUrl(pathOrUrl: string): string {
  return pathOrUrl.startsWith('/') && !pathOrUrl.startsWith('//') ? `${SITE_ORIGIN}${pathOrUrl}` : pathOrUrl;
}
