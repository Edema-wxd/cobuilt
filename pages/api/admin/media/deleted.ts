import { createRoute } from '@/lib/http/route';
import { RATE_LIMITS } from '@/lib/rateLimit';
import * as library from '@/lib/repositories/media-library';

/**
 * GET /api/admin/media/deleted: library uploads deleted and not yet removed
 * for good, each with when the nightly run will remove it
 * (docs/media-library.md).
 */
export default createRoute({
  GET: {
    roles: ['admin'],
    permission: 'media:delete',
    rateLimit: RATE_LIMITS.api,
    handler: async () => {
      const uploads = await library.listDeletedUploads();
      return {
        results: uploads.map((upload) => ({
          ...upload,
          removeAfter: new Date(
            new Date(upload.deletedAt!).getTime() + library.DELETE_GRACE_HOURS * 3600_000,
          ).toISOString(),
        })),
      };
    },
  },
});
