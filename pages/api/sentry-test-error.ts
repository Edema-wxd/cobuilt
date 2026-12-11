import { createRoute } from '@/lib/http/route';

/**
 * TEMPORARY: GET /api/sentry-test-error throws, so the route pipeline reports
 * the error to Sentry. Used once to prove error reporting works end to end on
 * a preview deployment. Remove after the test; never merge to main.
 */
export default createRoute({
  GET: {
    handler: () => {
      throw new Error(`Sentry test error ${Date.now()}`);
    },
  },
});
