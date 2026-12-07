import { z } from 'zod';
import { createRoute } from '@/lib/http/route';
import { RATE_LIMITS } from '@/lib/rateLimit';
import { conflict, notFound } from '@/lib/http/errors';
import * as library from '@/lib/repositories/media-library';
import * as audit from '@/lib/repositories/audit';
import { AUDIT_ACTIONS } from '@/lib/repositories/audit';

/**
 * One image uploaded to the media library (docs/media-library.md).
 *
 *   GET     the upload and every record that refers to it; `deletable` is true
 *           only when nothing does
 *   DELETE  deletes it softly, only when nothing refers to it (409 with the
 *           references otherwise). It leaves the library at once and can be
 *           restored for a day; the nightly run then removes it for good.
 */

const params = z.object({ imageId: z.string().uuid() });
const GONE = 'That image is not in the library.';

function describe(references: library.ImageReference[]): string {
  const named = references.map((r) => (r.label ? `${r.where} “${r.label}”` : r.where));
  const shown = named.slice(0, 4).join(', ');
  const more = named.length > 4 ? ` and ${named.length - 4} more` : '';
  return `This image is still used by ${shown}${more}. Remove it from there first, so no page shows a broken image.`;
}

export default createRoute({
  GET: {
    query: params,
    roles: ['admin', 'editor'],
    permission: 'media:write',
    rateLimit: RATE_LIMITS.api,
    handler: async ({ query }) => {
      const upload = await library.getUpload(query.imageId);
      if (!upload) throw notFound(GONE);
      const usedIn = await library.referencesTo(upload);
      return { ...upload, usedIn, deletable: usedIn.length === 0 && upload.deletedAt === null };
    },
  },

  DELETE: {
    query: params,
    roles: ['admin'],
    permission: 'media:delete',
    rateLimit: RATE_LIMITS.api,
    handler: async ({ query, auth, ip }) => {
      const outcome = await library.softDeleteUpload(query.imageId, auth!.userId);
      if (outcome.status === 'missing') throw notFound(GONE);
      if (outcome.status === 'in-use') throw conflict(describe(outcome.references), { usedIn: outcome.references });

      await audit.record({
        actorId: auth!.userId,
        actorEmail: auth!.email,
        action: AUDIT_ACTIONS.MEDIA_IMAGE_DELETED,
        entityType: 'media_image',
        entityId: outcome.upload.id,
        changes: { name: outcome.upload.name, url: outcome.upload.url },
        ipAddress: ip,
      });
      const removeAfter = new Date(
        new Date(outcome.upload.deletedAt!).getTime() + library.DELETE_GRACE_HOURS * 3600_000,
      ).toISOString();
      return { ...outcome.upload, removeAfter };
    },
  },
});
