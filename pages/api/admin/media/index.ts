import { z } from 'zod';
import { createRoute, created } from '@/lib/http/route';
import { RATE_LIMITS } from '@/lib/rateLimit';
import { badRequest } from '@/lib/http/errors';
import { deleteFile, lookupFile } from '@/lib/storage/uploadthing';
import { LIBRARY_KINDS, listLibrary, recordUpload } from '@/lib/repositories/media-library';
import * as audit from '@/lib/repositories/audit';
import { AUDIT_ACTIONS } from '@/lib/repositories/audit';
import { logger } from '@/lib/logger';

/**
 * The media library (docs/media-library.md).
 *
 *   GET  every image already on the site, newest use first, with where each
 *        is used: `?q=` searches addresses, descriptions and where it is used,
 *        `?kind=` keeps one source, `?https=1` leaves out site paths.
 *   POST records an image uploaded through the `libraryImage` UploadThing
 *        route and returns its address. If the record cannot be written the
 *        file is deleted, so no orphan is left behind.
 */

const listQuery = z.object({
  q: z.string().trim().max(200).optional().default(''),
  kind: z.enum(LIBRARY_KINDS).or(z.literal('')).optional().default(''),
  https: z.enum(['0', '1']).optional().default('0'),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
});

const uploadBody = z.object({
  fileKey: z.string().trim().min(1).max(255),
  name: z.string().trim().min(1).max(255),
});

export default createRoute({
  GET: {
    query: listQuery,
    roles: ['admin', 'editor'],
    permission: 'media:write',
    rateLimit: RATE_LIMITS.api,
    handler: async ({ query: input }) => {
      const params = input as z.infer<typeof listQuery>;
      return listLibrary({ q: params.q, kind: params.kind, httpsOnly: params.https === '1', page: params.page });
    },
  },
  POST: {
    body: uploadBody,
    roles: ['admin', 'editor'],
    permission: 'media:write',
    rateLimit: RATE_LIMITS.api,
    handler: async ({ body: input, auth, ip }) => {
      const body = input as z.infer<typeof uploadBody>;
      const file = await lookupFile(body.fileKey);
      if (!file.exists || !file.url) throw badRequest('The upload did not finish. Try it again.');

      try {
        const image = await recordUpload({
          fileKey: body.fileKey,
          url: file.url,
          name: body.name,
          sizeBytes: file.sizeBytes,
          uploadedBy: auth!.userId,
        });
        await audit.record({
          actorId: auth!.userId,
          actorEmail: auth!.email,
          action: AUDIT_ACTIONS.MEDIA_IMAGE_UPLOADED,
          entityType: 'media_image',
          entityId: image.id,
          changes: { name: body.name, sizeBytes: file.sizeBytes },
          ipAddress: ip,
        });
        return created(image);
      } catch (error) {
        await deleteFile(body.fileKey).catch((cleanup: unknown) =>
          logger.warn('Could not delete an unrecorded library image', {
            key: body.fileKey,
            error: cleanup instanceof Error ? cleanup.message : String(cleanup),
          }),
        );
        throw error;
      }
    },
  },
});
