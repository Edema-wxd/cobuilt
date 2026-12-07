import { UTApi, UploadThingError } from 'uploadthing/server';
import { createUploadthing, type FileRouter } from 'uploadthing/next-legacy';
import { env } from '../env';
import { logger } from '../logger';
import { bearerToken } from '../auth/jwt';
import { authenticateBearer } from '../auth/session';
import { GALLERY_UPLOAD } from '../gallery';

/* UploadThingError is how middleware reports a rejection to the client. */
/* eslint-disable @typescript-eslint/only-throw-error */

/**
 * Object storage for 3D tour assets (§7) and gallery photographs, provided by
 * UploadThing.
 *
 * Uploads still go straight from the browser to storage rather than through an
 * API route: a 50 MB .glb would hold a worker for the whole transfer and hit
 * the default body limit (docs/decisions.md §2.2). The file router below is
 * the authorisation point: UploadThing only issues upload URLs for a request
 * its middleware lets through, then the browser registers the returned key
 * with POST /api/admin/tours, or POST /api/admin/gallery/[albumId]/images.
 */

declare global {
  var __cobuiltUtApi: UTApi | undefined;
}

export function utapi(): UTApi {
  // UTApi reads UPLOADTHING_TOKEN from the environment itself.
  globalThis.__cobuiltUtApi ??= new UTApi();
  return globalThis.__cobuiltUtApi;
}

export function isStorageConfigured(): boolean {
  return Boolean(env.UPLOADTHING_TOKEN);
}

/** File extensions accepted for tour models. */
const MODEL_EXTENSIONS = ['glb', 'gltf', 'zip'];

/** 16 MB, as GALLERY_UPLOAD.maxFileBytes; UploadThing takes the size as a literal. */
const GALLERY_FILE_LIMIT = { maxFileSize: '16MB', maxFileCount: GALLERY_UPLOAD.maxFileCount } as const;

const f = createUploadthing();

/*
 * Download centre documents (docs/decisions.md §2.25): one PDF per upload,
 * for admins and editors holding `downloads:write`, registered afterwards
 * with POST /api/admin/documents.
 */

/** The largest document accepted. A company profile with photography is rarely over 20 MB. */
export const MAX_DOCUMENT_UPLOAD_BYTES = 32 * 1024 * 1024;

/** The middleware for the `document` route. Exported for its tests. */
export async function authoriseDocumentUpload(
  authorization: string | null | undefined,
  files: ReadonlyArray<{ name: string; size: number }>,
): Promise<{ userId: string }> {
  const token = bearerToken(authorization);
  if (!token) throw new UploadThingError('Sign in to upload.');

  let auth;
  try {
    auth = await authenticateBearer(token);
  } catch {
    throw new UploadThingError('Your session has expired. Sign in again.');
  }

  const allowed =
    (auth.role === 'admin' || auth.role === 'editor') && auth.permissions.has('downloads:write');
  if (!allowed) throw new UploadThingError('Your role does not allow this.');

  for (const file of files) {
    if (file.name.split('.').pop()?.toLowerCase() !== 'pdf') {
      throw new UploadThingError('The document must be a PDF.');
    }
    if (file.size > MAX_DOCUMENT_UPLOAD_BYTES) {
      throw new UploadThingError(`File exceeds the ${MAX_DOCUMENT_UPLOAD_BYTES / 1024 / 1024} MB limit.`);
    }
  }

  return { userId: auth.userId };
}

/** Media library images (docs/media-library.md): the browser checks these first too. */
export const LIBRARY_IMAGE_UPLOAD = {
  maxFileBytes: 4 * 1024 * 1024,
  mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  extensions: ['jpg', 'jpeg', 'png', 'webp'],
} as const;

const LIBRARY_IMAGE_LIMIT = { maxFileSize: '4MB', maxFileCount: 1 } as const;

/** The middleware for the `libraryImage` route. Exported for its tests. */
export async function authoriseLibraryImageUpload(
  authorization: string | null | undefined,
  files: ReadonlyArray<{ name: string; size: number; type: string }>,
): Promise<{ userId: string }> {
  const token = bearerToken(authorization);
  if (!token) throw new UploadThingError('Sign in to upload.');

  let auth;
  try {
    auth = await authenticateBearer(token);
  } catch {
    throw new UploadThingError('Your session has expired. Sign in again.');
  }

  const allowed = (auth.role === 'admin' || auth.role === 'editor') && auth.permissions.has('media:write');
  if (!allowed) throw new UploadThingError('Your role does not allow this.');

  for (const file of files) {
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    const extensionOk = (LIBRARY_IMAGE_UPLOAD.extensions as readonly string[]).includes(extension);
    const typeOk = (LIBRARY_IMAGE_UPLOAD.mimeTypes as readonly string[]).includes(file.type);
    if (!extensionOk || !typeOk) throw new UploadThingError('Use a PNG, JPEG or WebP image.');
    if (file.size > LIBRARY_IMAGE_UPLOAD.maxFileBytes) {
      throw new UploadThingError(`The image is over ${LIBRARY_IMAGE_UPLOAD.maxFileBytes / 1024 / 1024} MB.`);
    }
  }

  return { userId: auth.userId };
}

export const uploadRouter = {
  tourModel: f(
    // Individual files are capped by the middleware against MAX_TOUR_UPLOAD_BYTES;
    // this is the ceiling UploadThing itself enforces.
    { blob: { maxFileSize: '64MB', maxFileCount: 1 } },
  )
    .middleware(async ({ req, files }) => {
      const token = bearerToken(req.headers.authorization);
      if (!token) throw new UploadThingError('Sign in to upload.');

      let auth;
      try {
        auth = await authenticateBearer(token);
      } catch {
        throw new UploadThingError('Your session has expired. Sign in again.');
      }

      const allowed =
        (auth.role === 'admin' || auth.role === 'editor') && auth.permissions.has('tours:write');
      if (!allowed) throw new UploadThingError('Your role does not allow this.');

      for (const file of files) {
        const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
        if (!MODEL_EXTENSIONS.includes(extension)) {
          throw new UploadThingError('The model must be a .glb, .gltf or .zip file.');
        }
        if (file.size > env.MAX_TOUR_UPLOAD_BYTES) {
          throw new UploadThingError(
            `File exceeds the ${Math.round(env.MAX_TOUR_UPLOAD_BYTES / 1024 / 1024)} MB limit.`,
          );
        }
      }

      return { userId: auth.userId };
    })
    .onUploadComplete(({ metadata, file }) => {
      logger.info('Tour model uploaded', { userId: metadata.userId, key: file.key });
    }),

  document: f({ pdf: { maxFileSize: '32MB', maxFileCount: 1 } })
    .middleware(({ req, files }) => authoriseDocumentUpload(req.headers.authorization, files))
    .onUploadComplete(({ metadata, file }) => {
      logger.info('Document uploaded', { userId: metadata.userId, key: file.key });
    }),

  /**
   * Gallery photographs, up to 20 at a time (docs/decisions.md §2.24). Gated
   * exactly as `tourModel` is — a signed-in admin or editor holding the
   * route's permission — by `gallery:write`. Only JPEG, PNG and WebP are
   * accepted: they are what every browser displays and the image optimiser
   * resizes, which a HEIC or TIFF original is not.
   */
  galleryImage: f(
    // The ceiling UploadThing itself enforces per type; the middleware checks
    // each file against GALLERY_UPLOAD too, and the batch as a whole.
    {
      'image/jpeg': GALLERY_FILE_LIMIT,
      'image/png': GALLERY_FILE_LIMIT,
      'image/webp': GALLERY_FILE_LIMIT,
    },
  )
    .middleware(async ({ req, files }) => {
      const token = bearerToken(req.headers.authorization);
      if (!token) throw new UploadThingError('Sign in to upload.');

      let auth;
      try {
        auth = await authenticateBearer(token);
      } catch {
        throw new UploadThingError('Your session has expired. Sign in again.');
      }

      const allowed =
        (auth.role === 'admin' || auth.role === 'editor') && auth.permissions.has('gallery:write');
      if (!allowed) throw new UploadThingError('Your role does not allow this.');

      if (files.length > GALLERY_UPLOAD.maxFileCount) {
        throw new UploadThingError(`Upload at most ${GALLERY_UPLOAD.maxFileCount} images at a time.`);
      }
      for (const file of files) {
        const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
        const extensionOk = (GALLERY_UPLOAD.extensions as readonly string[]).includes(extension);
        const typeOk = (GALLERY_UPLOAD.mimeTypes as readonly string[]).includes(file.type);
        if (!extensionOk || !typeOk) {
          throw new UploadThingError(`“${file.name}” is not a JPEG, PNG or WebP image.`);
        }
        if (file.size > GALLERY_UPLOAD.maxFileBytes) {
          throw new UploadThingError(
            `“${file.name}” exceeds the ${GALLERY_UPLOAD.maxFileBytes / 1024 / 1024} MB limit.`,
          );
        }
      }

      return { userId: auth.userId };
    })
    .onUploadComplete(({ metadata, file }) => {
      logger.info('Gallery image uploaded', { userId: metadata.userId, key: file.key });
    }),

  /**
   * Images for the media library (docs/media-library.md), used by every image
   * field in the console: article covers and figures, project, portrait and
   * thumbnail images. PNG, JPEG and WebP up to 4 MB; never SVG, which can
   * carry script. Registered afterwards with POST /api/admin/media.
   */
  libraryImage: f({
    'image/jpeg': LIBRARY_IMAGE_LIMIT,
    'image/png': LIBRARY_IMAGE_LIMIT,
    'image/webp': LIBRARY_IMAGE_LIMIT,
  })
    .middleware(({ req, files }) => authoriseLibraryImageUpload(req.headers.authorization, files))
    .onUploadComplete(({ metadata, file }) => {
      logger.info('Library image uploaded', { userId: metadata.userId, key: file.key });
    }),
} satisfies FileRouter;

export type UploadRouter = typeof uploadRouter;

/**
 * Confirms an uploaded file exists and reports its size and public URL. Called
 * before a tour row is created, so an upload that never completed cannot leave
 * a tour record pointing at nothing.
 */
export async function lookupFile(
  key: string,
): Promise<{ exists: boolean; sizeBytes: number; url: string | null }> {
  try {
    const { data } = await utapi().getFileUrls(key);
    const url = data[0]?.url ?? null;
    if (!url) return { exists: false, sizeBytes: 0, url: null };

    const head = await fetch(url, { method: 'HEAD' });
    if (!head.ok) return { exists: false, sizeBytes: 0, url: null };

    return {
      exists: true,
      sizeBytes: Number(head.headers.get('content-length') ?? 0),
      url,
    };
  } catch (error) {
    logger.debug('File lookup failed', {
      key,
      error: error instanceof Error ? error.message : String(error),
    });
    return { exists: false, sizeBytes: 0, url: null };
  }
}

export async function deleteFile(key: string): Promise<void> {
  await utapi().deleteFiles(key);
}

/** Deletes several stored files in one request — an album's, when it is deleted. */
export async function deleteFiles(keys: readonly string[]): Promise<void> {
  if (keys.length === 0) return;
  await utapi().deleteFiles([...keys]);
}
