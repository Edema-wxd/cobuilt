'use client';

import { useState } from 'react';
import { PageHeader, btnSmall, formatDateTime, muted, panel } from '../../kit';
import { KIND_LABELS, LibraryBrowser } from './library';
import type { LibraryImage } from './library';

/**
 * `/admin/media`: every image already on the site (docs/media-library.md).
 * Choosing one shows where it is used and its address to copy; every image
 * field in the console offers the same library through "Choose from library".
 */
export default function MediaLibrary() {
  const [selected, setSelected] = useState<LibraryImage | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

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
        <p className="mb-4 text-[0.875rem] text-msg-ok" role="status">
          {notice}
        </p>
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
              setNotice('Uploaded. It is now in the library for every image field.');
              setRefresh((n) => n + 1);
            }}
          />
        </section>

        <aside className={`${panel} flex flex-col gap-4 px-4 py-4 xl:sticky xl:top-6`} aria-label="Selected image">
          {selected ? (
            <>
              <img src={selected.url} alt={selected.alt ?? ''} className="w-full border border-line bg-zinc-100 object-contain" />
              <div className="flex flex-col gap-1.5">
                <p className="text-[0.75rem] font-semibold uppercase tracking-[0.14em] text-ink">Address</p>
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
                <p className="text-[0.75rem] font-semibold uppercase tracking-[0.14em] text-ink">Description</p>
                <p className="text-[0.875rem] text-zinc-700">{selected.alt ?? 'None written yet.'}</p>
              </div>
              <div className="flex flex-col gap-1.5">
                <p className="text-[0.75rem] font-semibold uppercase tracking-[0.14em] text-ink">Used in</p>
                <ul className="flex flex-col gap-1 text-[0.875rem] text-zinc-700">
                  {selected.uses.map((use) => (
                    <li key={`${use.kind}-${use.label}`}>
                      <span className="text-zinc-500">{KIND_LABELS[use.kind]}:</span> {use.label}
                    </li>
                  ))}
                </ul>
                <p className={muted}>Last added or used {formatDateTime(selected.lastUsedAt)}.</p>
              </div>
            </>
          ) : (
            <p className={muted}>Choose an image to see where it is used and copy its address.</p>
          )}
        </aside>
      </div>
    </>
  );
}
