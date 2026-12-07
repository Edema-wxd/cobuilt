import { z } from 'zod';
import { createRoute, created } from '@/lib/http/route';
import { RATE_LIMITS } from '@/lib/rateLimit';
import { badRequest } from '@/lib/http/errors';
import { deleteFile, lookupFile } from '@/lib/storage/uploadthing';
import * as posts from '@/lib/repositories/news-posts';
import * as audit from '@/lib/repositories/audit';
import { AUDIT_ACTIONS } from '@/lib/repositories/audit';
import { logger } from '@/lib/logger';

/**
 * POST /api/admin/news/images: records an image uploaded from the article
 * editor (the `newsImage` UploadThing route) and returns its address. If the
 * record cannot be written the file is deleted, so no orphan is left behind.
 */

const imageBody = z.object({
  fileKey: z.string().trim().min(1).max(255),
  name: z.string().trim().min(1).max(255),
});

export default createRoute({
  POST: {
    body: imageBody,
    roles: ['admin', 'editor'],
    permission: 'news:write',
    rateLimit: RATE_LIMITS.api,
    handler: async ({ body, auth, ip }) => {
      const file = await lookupFile(body.fileKey);
      if (!file.exists || !file.url) throw badRequest('The upload did not finish. Try it again.');

      try {
        const image = await posts.recordImage({
          fileKey: body.fileKey,
          url: file.url,
          name: body.name,
          sizeBytes: file.sizeBytes,
          uploadedBy: auth!.userId,
        });
        await audit.record({
          actorId: auth!.userId,
          actorEmail: auth!.email,
          action: AUDIT_ACTIONS.NEWS_IMAGE_UPLOADED,
          entityType: 'news_image',
          entityId: image.id,
          changes: { name: body.name, sizeBytes: file.sizeBytes },
          ipAddress: ip,
        });
        return created(image);
      } catch (error) {
        await deleteFile(body.fileKey).catch((cleanup: unknown) =>
          logger.warn('Could not delete an unrecorded article image', {
            key: body.fileKey,
            error: cleanup instanceof Error ? cleanup.message : String(cleanup),
          }),
        );
        throw error;
      }
    },
  },
});
