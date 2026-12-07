'use client';

import { useState } from 'react';
import { ApiFailure, api } from '../../auth-client';
import { useSession } from '../console-shell';
import { PageHeader, btnSmall, btnSmallDanger, formatDateTime, muted, panel, useResource } from '../../kit';
import { KIND_LABELS, LibraryBrowser } from './library';
import type { LibraryImage } from './library';

/**
 * `/admin/media`: every image already on the site (docs/media-library.md).
 * Choosing one shows where it is used and its address to copy; every image
 * field in the console offers the same library through "Choose from library".
 *
 * Admins can delete an image uploaded to the library, safely: only when the
 * server finds nothing on the site that refers to it, and restorably for a
 * day before the nightly run removes it for good.
 */

interface UploadCheck {
  id: string;
  name: string;
  deletable: boolean;
  usedIn: { where: string; label: string | null }[];
}

interface DeletedUpload {
  id: string;
  url: string;
  name: string;
  deletedAt: string;
  removeAfter: string;
}

const heading = 'text-[0.75rem] font-semibold uppercase tracking-[0.14em] text-ink';

function failureText(failure: unknown): string {
  return failure instanceof ApiFailure ? failure.message : 'No connection to the server.';
}

export default function MediaLibrary() {
  const { can } = useSession();
  const canDelete = can('media:delete');
  const [selected, setSelected] = useState<LibraryImage | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean; undoId?: string } | null>(null);
  const deleted = useResource<{ results: DeletedUpload[] }>(canDelete ? `/api/admin/media/deleted?v=${refresh}` : null);

  async function restore(id: string): Promise<void> {
    try {
      await api(`/api/admin/media/${id}/restore`, { method: 'POST' });
      setNotice({ text: 'Restored. The image is back in the library.' });
      setRefresh((n) => n + 1);
    } catch (failure) {
      setNotice({ text: failureText(failure), bad: true });
    }
  }

  async function copy(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <PageHeader label="Media" title="Media library">
        Every image already on the site: uploads, gallery photographs, article and project images, portraits, passport
        photographs and thumbnails. Every image field in the console has a &ldquo;Choose from library&rdquo; button that
        opens this list, so an image is uploaded once and reused.
      </PageHeader>

      {notice ? (
        <div className="mb-4 flex flex-wrap items-center gap-3" role={notice.bad ? 'alert' : 'status'}>
          <p className={`text-[0.875rem] ${notice.bad ? 'text-msg-bad' : 'text-msg-ok'}`}>{notice.text}</p>
          {notice.undoId ? (
            <button className={btnSmall} type="button" onClick={() => void restore(notice.undoId!)}>
              Undo
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section className={`${panel} px-5 py-5`} aria-label="Images">
          <LibraryBrowser
            selectedUrl={selected?.url ?? null}
            refresh={refresh}
            onSelect={(image) => {
              setSelected(image);
              setCopied(false);
            }}
            onUploaded={(image) => {
              setSelected(image);
              setNotice({ text: 'Uploaded. It is now in the library for every image field.' });
              setRefresh((n) => n + 1);
            }}
          />
        </section>

        <aside className={`${panel} flex flex-col gap-4 px-4 py-4 xl:sticky xl:top-6`} aria-label="Selected image">
          {selected ? (
            <>
              <img src={selected.url} alt={selected.alt ?? ''} className="w-full border border-line bg-zinc-100 object-contain" />
              <div className="flex flex-col gap-1.5">
                <p className={heading}>Address</p>
                <p className="font-mono text-[0.75rem] break-all text-zinc-700">{selected.url}</p>
                <div className="flex flex-wrap gap-2">
                  <button className={btnSmall} type="button" onClick={() => void copy(selected.url)}>
                    {copied ? 'Copied' : 'Copy address'}
                  </button>
                  <a className={btnSmall} href={selected.url} target="_blank" rel="noopener noreferrer">
                    Open full size
                  </a>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <p className={heading}>Description</p>
                <p className="text-[0.875rem] text-zinc-700">{selected.alt ?? 'None written yet.'}</p>
              </div>
              <div className="flex flex-col gap-1.5">
                <p className={heading}>Used in</p>
                <ul className="flex flex-col gap-1 text-[0.875rem] text-zinc-700">
                  {selected.uses.map((use) => (
                    <li key={`${use.kind}-${use.label}`}>
                      <span className="text-zinc-500">{KIND_LABELS[use.kind]}:</span> {use.label}
                    </li>
                  ))}
                </ul>
                <p className={muted}>Last added or used {formatDateTime(selected.lastUsedAt)}.</p>
              </div>
              {canDelete ? (
                <DeleteSection
                  key={`${selected.url}-${refresh}`}
                  image={selected}
                  onDeleted={(id, removeAfter) => {
                    setSelected(null);
                    setNotice({
                      text: `Deleted. It is out of the library now and removed for good after ${formatDateTime(removeAfter)}.`,
                      undoId: id,
                    });
                    setRefresh((n) => n + 1);
                  }}
                />
              ) : null}
            </>
          ) : (
            <p className={muted}>Choose an image to see where it is used and copy its address.</p>
          )}
        </aside>
      </div>

      {canDelete && deleted.data?.results.length ? (
        <section className={`${panel} mt-6 flex flex-col gap-3 px-5 py-5`} aria-labelledby="deleted-title">
          <h2 id="deleted-title" className="text-[1rem] font-medium text-ink">
            Recently deleted
          </h2>
          <p className={muted}>
            Out of the library, and restorable until the nightly clean-up after the date shown. That clean-up checks once
            more that nothing uses each image, and restores any that something does.
          </p>
          <ul className="flex flex-col divide-y divide-line">
            {deleted.data.results.map((upload) => (
              <li key={upload.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <img src={upload.url} alt="" className="h-12 w-16 border border-line bg-zinc-100 object-cover" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[0.875rem] text-ink">{upload.name}</span>
                  <span className={muted}>
                    Deleted {formatDateTime(upload.deletedAt)}, removed for good after {formatDateTime(upload.removeAfter)}
                  </span>
                </span>
                <button className={btnSmall} type="button" onClick={() => void restore(upload.id)}>
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

/**
 * Asks the server where the image is used; offers Delete only when nowhere.
 * The server checks again when it deletes, so a stale answer cannot break a page.
 */
function DeleteSection({
  image,
  onDeleted,
}: {
  image: LibraryImage;
  onDeleted: (id: string, removeAfter: string) => void;
}) {
  const check = useResource<UploadCheck>(image.uploadId ? `/api/admin/media/${image.uploadId}` : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove(): Promise<void> {
    if (!image.uploadId) return;
    const sure = window.confirm(
      'Delete this image? It leaves the library now. You can restore it until tomorrow night, when it is removed for good.',
    );
    if (!sure) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ id: string; removeAfter: string }>(`/api/admin/media/${image.uploadId}`, {
        method: 'DELETE',
      });
      onDeleted(result.id, result.removeAfter);
    } catch (failure) {
      setError(failureText(failure));
      check.reload();
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5 border-t border-line pt-4">
      <p className={heading}>Delete</p>
      {!image.uploadId ? (
        <p className={muted}>
          Only images uploaded to the library can be deleted here. This one belongs to where it is used: change or remove
          it there.
        </p>
      ) : check.loading ? (
        <p className={muted}>Checking every page, article and setting for this image…</p>
      ) : check.error ? (
        <p className="text-[0.813rem] text-msg-bad" role="alert">
          {check.error}
        </p>
      ) : check.data && !check.data.deletable ? (
        <>
          <p className="text-[0.813rem] text-zinc-700">
            In use, so it cannot be deleted without leaving a broken image. Remove it from these first:
          </p>
          <ul className="flex list-disc flex-col gap-0.5 pl-5 text-[0.813rem] text-zinc-700">
            {check.data.usedIn.map((use, index) => (
              <li key={index}>
                {use.where}
                {use.label ? `: ${use.label}` : ''}
              </li>
            ))}
          </ul>
        </>
      ) : check.data ? (
        <>
          <p className="text-[0.813rem] text-zinc-700">Nothing on the site uses this image, so it can be deleted safely.</p>
          <button className={`${btnSmallDanger} self-start`} type="button" disabled={busy} onClick={() => void remove()}>
            {busy ? 'Deleting…' : 'Delete image'}
          </button>
        </>
      ) : null}
      {error ? (
        <p className="text-[0.813rem] text-msg-bad" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
