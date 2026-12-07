import { z } from 'zod';
import { createRoute } from '@/lib/http/route';
import { RATE_LIMITS } from '@/lib/rateLimit';
import { notFound } from '@/lib/http/errors';
import * as library from '@/lib/repositories/media-library';
import * as audit from '@/lib/repositories/audit';
import { AUDIT_ACTIONS } from '@/lib/repositories/audit';

/**
 * POST /api/admin/media/{imageId}/restore: brings a deleted library upload
 * back, until the nightly run has removed it for good (docs/media-library.md).
 */

const params = z.object({ imageId: z.string().uuid() });

export default createRoute({
  POST: {
    query: params,
    roles: ['admin'],
    permission: 'media:delete',
    rateLimit: RATE_LIMITS.api,
    handler: async ({ query, auth, ip }) => {
      const upload = await library.restoreUpload(query.imageId);
      if (!upload) throw notFound('That image is not waiting to be removed. It may already be gone for good.');
      await audit.record({
        actorId: auth!.userId,
        actorEmail: auth!.email,
        action: AUDIT_ACTIONS.MEDIA_IMAGE_RESTORED,
        entityType: 'media_image',
        entityId: upload.id,
        changes: { name: upload.name, url: upload.url },
        ipAddress: ip,
      });
      return upload;
    },
  },
});
