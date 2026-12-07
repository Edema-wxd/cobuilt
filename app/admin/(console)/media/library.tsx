'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { genUploader } from 'uploadthing/client';
import type { UploadRouter } from '@/lib/storage/uploadthing';
import type { LibraryImage, LibraryKind } from '@/lib/repositories/media-library';
import { ApiFailure, api, authHeaders } from '../../auth-client';
import { btnSmall, btnSmallOrange, filterInput, filterSelect, formatDateTime, muted, withQuery } from '../../kit';

/**
 * The media library in the console (docs/media-library.md): a searchable grid
 * of every image already on the site, the picker every image field opens, and
 * uploads into the library.
 */

export type { LibraryImage, LibraryKind };

export const KIND_LABELS: Record<LibraryKind, string> = {
  upload: 'Upload',
  gallery: 'Gallery',
  news: 'News',
  project: 'Project',
  leadership: 'Leadership',
  passport: 'Passport',
  video: 'Video',
  tour: '3D tour',
};

const { uploadFiles } = genUploader<UploadRouter>({ package: 'uploadthing' });

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const IMAGE_MAX = 4 * 1024 * 1024;

/** Uploads an image into the library and returns its address. Checks type and size first. */
export async function uploadLibraryImage(file: File): Promise<string> {
  return (await uploadToLibrary(file)).url;
}

/** As uploadLibraryImage, with the library record's id. */
async function uploadToLibrary(file: File): Promise<{ id: string; url: string }> {
  if (!IMAGE_TYPES.includes(file.type)) throw new ApiFailure(0, 'Use a PNG, JPEG or WebP image. SVG is not accepted.');
  if (file.size > IMAGE_MAX) throw new ApiFailure(0, 'The image is over 4 MB. Export a smaller copy.');
  let uploaded;
  try {
    uploaded = await uploadFiles('libraryImage', { files: [file], headers: await authHeaders() });
  } catch (failure) {
    const text = failure instanceof Error ? failure.message : '';
    throw new ApiFailure(0, text || 'The upload failed. Check your connection, then try again.');
  }
  const key = uploaded[0]?.key;
  if (!key) throw new ApiFailure(0, 'Storage did not return the file.');
  return api<{ id: string; url: string }>('/api/admin/media', { method: 'POST', json: { fileKey: key, name: file.name } });
}

function failureText(failure: unknown, fallback: string): string {
  return failure instanceof ApiFailure ? failure.message : fallback;
}

/** "Project: Ocean Ridge" for the first use, "and 2 more" after it. */
function usedIn(image: LibraryImage): string {
  const [first, ...rest] = image.uses;
  if (!first) return '';
  return `${KIND_LABELS[first.kind]}: ${first.label}${rest.length ? `, and ${rest.length} more` : ''}`;
}

interface BrowserProps {
  /** Leave out site paths, for fields that take only https:// addresses. */
  httpsOnly?: boolean;
  selectedUrl?: string | null;
  onSelect: (image: LibraryImage) => void;
  /** Called with the address of an image just uploaded from the browser. */
  onUploaded: (image: LibraryImage) => void;
  /** Changes when the parent wants the list loaded again. */
  refresh?: number;
}

/** Search, filter, upload and a grid of images, a page at a time. */
export function LibraryBrowser({ httpsOnly = false, selectedUrl, onSelect, onUploaded, refresh = 0 }: BrowserProps) {
  const ids = useId();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<LibraryKind | ''>('');
  const [images, setImages] = useState<LibraryImage[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const picker = useRef<HTMLInputElement>(null);

  // Search once typing pauses.
  useEffect(() => {
    const timer = window.setTimeout(() => setQ(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  // A new search, filter or refresh starts again from the first page.
  useEffect(() => setPage(1), [q, kind, httpsOnly, refresh]);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    api<{ results: LibraryImage[]; total: number }>(
      withQuery('/api/admin/media', { q, kind, https: httpsOnly ? 1 : undefined, page }),
    )
      .then((result) => {
        if (!current) return;
        setImages((previous) => (page === 1 ? result.results : [...previous, ...result.results]));
        setTotal(result.total);
      })
      .catch((failure: unknown) => {
        if (current) setError(failureText(failure, 'No connection to the server.'));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [q, kind, httpsOnly, page, refresh, attempt]);

  async function upload(file: File): Promise<void> {
    setUploadError(null);
    setUploading(true);
    try {
      const { id, url } = await uploadToLibrary(file);
      onUploaded({
        url,
        alt: null,
        uses: [{ kind: 'upload', label: file.name }],
        lastUsedAt: new Date().toISOString(),
        uploadId: id,
      });
    } catch (failure) {
      setUploadError(failureText(failure, 'The upload failed.'));
    } finally {
      setUploading(false);
    }
  }

  const filtered = Boolean(q || kind);

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <label className="sr-only" htmlFor={`${ids}-search`}>
            Search images
          </label>
          <input
            id={`${ids}-search`}
            className={filterInput}
            type="search"
            placeholder="Search images"
            maxLength={200}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            // The picker sits inside editors' forms: Enter here must not save them.
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault();
            }}
          />
          <label className="sr-only" htmlFor={`${ids}-kind`}>
            Used in
          </label>
          <select
            id={`${ids}-kind`}
            className={filterSelect}
            value={kind}
            onChange={(event) => setKind(event.target.value as LibraryKind | '')}
          >
            <option value="">Used anywhere</option>
            {(Object.keys(KIND_LABELS) as LibraryKind[]).map((value) => (
              <option key={value} value={value}>
                {value === 'upload' ? 'Uploaded to the library' : `Used in ${KIND_LABELS[value]}`}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button className={btnSmallOrange} type="button" disabled={uploading} onClick={() => picker.current?.click()}>
            {uploading ? 'Uploading…' : 'Upload a new image'}
          </button>
          <input
            ref={picker}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void upload(file);
            }}
          />
        </div>
      </div>
      {uploadError ? (
        <p className="text-[0.813rem] text-msg-bad" role="alert">
          {uploadError}
        </p>
      ) : null}

      <p className={muted} aria-live="polite">
        {loading && images.length === 0
          ? 'Loading images…'
          : error
            ? ''
            : total === 0
              ? filtered
                ? 'No images match.'
                : 'No images yet. Upload one to start the library.'
              : `${total.toLocaleString('en-GB')} ${total === 1 ? 'image' : 'images'}${filtered ? ' match' : ''}. PNG, JPEG or WebP uploads up to 4 MB.`}
      </p>

      {error ? (
        <div className="flex flex-wrap items-center gap-3" role="alert">
          <p className="text-[0.875rem] text-msg-bad">{error}</p>
          <button className={btnSmall} type="button" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : null}

      {images.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label="Images">
          {images.map((image) => {
            const selected = image.url === selectedUrl;
            return (
              <li key={image.url}>
                <button
                  type="button"
                  className={`group flex w-full cursor-pointer flex-col border bg-white text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange ${
                    selected ? 'border-orange ring-2 ring-orange' : 'border-zinc-300 hover:border-ink'
                  }`}
                  aria-pressed={selected}
                  title={image.uses.map((use) => `${KIND_LABELS[use.kind]}: ${use.label}`).join('\n')}
                  onClick={() => onSelect(image)}
                >
                  <span className="block aspect-[4/3] w-full overflow-hidden bg-zinc-100">
                    <img
                      src={image.url}
                      alt={image.alt ?? ''}
                      loading="lazy"
                      decoding="async"
                      className="size-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                  </span>
                  <span className="flex flex-col gap-0.5 px-2.5 py-2">
                    <span className="line-clamp-1 text-[0.813rem] text-ink">{usedIn(image)}</span>
                    <span className="text-[0.719rem] text-zinc-600 tabular-nums">{formatDateTime(image.lastUsedAt)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {images.length < total ? (
        <button
          className={`${btnSmall} self-center`}
          type="button"
          disabled={loading}
          onClick={() => setPage((n) => n + 1)}
        >
          {loading ? 'Loading…' : `Show more (${(total - images.length).toLocaleString('en-GB')} left)`}
        </button>
      ) : null}
    </div>
  );
}

/** The library as a modal: choosing an image, or uploading one, hands it back and closes. */
export function MediaPicker({
  open,
  onClose,
  onPick,
  httpsOnly,
  title = 'Choose an image',
}: {
  open: boolean;
  onClose: () => void;
  onPick: (image: LibraryImage) => void;
  httpsOnly?: boolean;
  title?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  const choose = useCallback(
    (image: LibraryImage) => {
      onPick(image);
      onClose();
    },
    [onPick, onClose],
  );

  return (
    <dialog
      ref={dialog}
      aria-labelledby={headingId}
      className="m-auto max-h-[92vh] w-[min(64rem,94vw)] overflow-hidden border border-zinc-300 bg-zinc-50 p-0 text-ink backdrop:bg-ink/60"
      onClose={onClose}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog itself.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-zinc-300 bg-white px-5 py-3.5">
          <h2 id={headingId} className="text-[1.0625rem] font-medium">
            {title}
          </h2>
          <button className={btnSmall} type="button" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {open ? <LibraryBrowser httpsOnly={httpsOnly} onSelect={choose} onUploaded={choose} /> : null}
        </div>
      </div>
    </dialog>
  );
}

/** A "Choose from library" button and its picker, for any image field. */
export function LibraryButton({
  onPick,
  httpsOnly,
  disabled,
  label = 'Choose from library',
  className = btnSmall,
}: {
  onPick: (image: LibraryImage) => void;
  httpsOnly?: boolean;
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button className={className} type="button" disabled={disabled} onClick={() => setOpen(true)}>
        {label}
      </button>
      <MediaPicker open={open} onClose={close} onPick={onPick} httpsOnly={httpsOnly} />
    </>
  );
}
