'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { NEWS_CATEGORY_LABELS, newsCategoryLabel } from '@/lib/news-categories';
import { MARKDOWN_TEMPLATE, MAX_BULK_BYTES, MAX_BULK_FILES, MAX_FILE_BYTES } from '@/lib/news/frontmatter';
import { STATE_LABELS } from '@/lib/news/post';
import type { PostState } from '@/lib/news/post';
import { CHECK_COUNT } from '@/lib/news/seo';
import type { NewsListEntry } from '@/lib/news/save';
import { ApiFailure, api } from '../../auth-client';
import { useSession } from '../console-shell';
import {
  PageHeader,
  StateBox,
  btnSmall,
  btnSmallOrange,
  filterInput,
  filterSelect,
  formatDateTime,
  formatNumber,
  muted,
  panel,
  td,
  th,
  useResource,
} from '../../kit';

/**
 * Every article, drafts and scheduled ones included: `GET /api/admin/news`
 * (docs/news-publishing.md). Markdown files import from here as drafts.
 */

/** The media centre's five categories, in its order (src/lib/news-categories.ts). */
export const CATEGORY_LABELS: Record<string, string> = NEWS_CATEGORY_LABELS;

export function categoryLabel(value: string | null): string {
  if (!value) return '-';
  return newsCategoryLabel(value);
}

export const STATE_TONE: Record<PostState, string> = {
  draft: 'text-zinc-700',
  scheduled: 'text-rust',
  published: 'text-msg-ok',
};

/** Starts a download of a text file made in the browser. */
export function downloadText(name: string, text: string, type = 'text/markdown'): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

interface ImportOutcome {
  name: string;
  ok: boolean;
  id?: string;
  slug?: string;
  note?: string;
  error?: string;
}

export default function NewsList() {
  const { can } = useSession();
  const list = useResource<{ results: NewsListEntry[] }>('/api/admin/news');
  const [search, setSearch] = useState('');
  const [state, setState] = useState<'' | PostState>('');
  const [importing, setImporting] = useState(false);
  const [outcome, setOutcome] = useState<{ text: string; bad: boolean; results: ImportOutcome[] } | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (list.data?.results ?? []).filter(
      (row) =>
        (!state || row.state === state) &&
        (!term || row.title.toLowerCase().includes(term) || row.slug.includes(term)),
    );
  }, [list.data, search, state]);

  async function importFiles(files: File[]): Promise<void> {
    setOutcome(null);
    if (files.length === 0) return;
    if (files.length > MAX_BULK_FILES) {
      setOutcome({ text: `Import at most ${MAX_BULK_FILES} files at a time.`, bad: true, results: [] });
      return;
    }
    const tooBig = files.find((file) => file.size > MAX_FILE_BYTES);
    if (tooBig) {
      setOutcome({ text: `“${tooBig.name}” is over ${MAX_FILE_BYTES / 1024} KB.`, bad: true, results: [] });
      return;
    }
    const total = files.reduce((sum, file) => sum + file.size, 0);
    if (total > MAX_BULK_BYTES) {
      setOutcome({
        text: `These files come to ${Math.round(total / 1024)} KB. Import at most ${MAX_BULK_BYTES / 1024} KB at a time.`,
        bad: true,
        results: [],
      });
      return;
    }

    setImporting(true);
    try {
      const payload = await Promise.all(files.map(async (file) => ({ name: file.name, text: await file.text() })));
      const response = await api<{ results: ImportOutcome[]; imported: number }>('/api/admin/news/import', {
        method: 'POST',
        json: { files: payload },
      });
      setOutcome({
        text: `${response.imported} of ${files.length} ${files.length === 1 ? 'file' : 'files'} imported as drafts.`,
        bad: response.imported < files.length,
        results: response.results,
      });
      list.reload();
    } catch (failure) {
      setOutcome({
        text: failure instanceof ApiFailure ? failure.message : 'No connection to the server.',
        bad: true,
        results: [],
      });
    } finally {
      setImporting(false);
      if (picker.current) picker.current.value = '';
    }
  }

  return (
    <>
      <PageHeader label="News" title="News and insights">
        Articles are written in Markdown, checked against an 18-point checklist for search and answer engines, and
        published, scheduled or kept as drafts. Drafts and scheduled articles are not on the public site.
      </PageHeader>

      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="sr-only" htmlFor="news-search">
            Search articles
          </label>
          <input
            id="news-search"
            className={filterInput}
            type="search"
            placeholder="Search articles"
            maxLength={200}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <label className="sr-only" htmlFor="news-state">
            State
          </label>
          <select
            id="news-state"
            className={filterSelect}
            value={state}
            onChange={(event) => setState(event.target.value as '' | PostState)}
          >
            <option value="">Every state</option>
            {(Object.keys(STATE_LABELS) as PostState[]).map((value) => (
              <option key={value} value={value}>
                {STATE_LABELS[value]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button className={btnSmall} type="button" onClick={() => downloadText('article-template.md', MARKDOWN_TEMPLATE)}>
            Download the template
          </button>
          {can('news:write') ? (
            <>
              <input
                ref={picker}
                className="sr-only"
                id="news-import"
                type="file"
                multiple
                accept=".md,.markdown,.txt,text/markdown,text/plain"
                tabIndex={-1}
                onChange={(event) => void importFiles([...(event.target.files ?? [])])}
              />
              <button className={btnSmall} type="button" disabled={importing} onClick={() => picker.current?.click()}>
                {importing ? 'Importing…' : 'Import .md files'}
              </button>
              <Link className={btnSmallOrange} href="/admin/news/new">
                New article
              </Link>
            </>
          ) : null}
        </div>
      </div>

      {outcome ? (
        <div className={`${panel} mb-5 px-5 py-4`} role={outcome.bad ? 'alert' : 'status'}>
          <p className={`text-[0.875rem] font-semibold ${outcome.bad ? 'text-msg-bad' : 'text-msg-ok'}`}>{outcome.text}</p>
          {outcome.results.length ? (
            <ul className="mt-2 flex flex-col gap-1.5 text-[0.875rem] text-zinc-700">
              {outcome.results.map((result) => (
                <li key={result.name}>
                  <span className="font-medium text-ink">{result.name}</span>:{' '}
                  {result.ok ? (
                    <>
                      <Link className="text-rust underline" href={`/admin/news/${result.id}`}>
                        draft at /news/{result.slug}
                      </Link>
                      {result.note ? <span className={muted}> {result.note}</span> : null}
                    </>
                  ) : (
                    <span className="text-msg-bad">{result.error}</span>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
          <button className={`${btnSmall} mt-3`} type="button" onClick={() => setOutcome(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      <section className={panel} aria-busy={list.loading}>
        {!list.data || rows.length === 0 ? (
          <StateBox
            loading={list.loading}
            error={list.error}
            onRetry={list.reload}
            empty={search || state ? 'No articles match.' : 'There are no articles yet.'}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-3xl border-collapse">
              <thead>
                <tr>
                  <th className={th} scope="col">Article</th>
                  <th className={th} scope="col">State</th>
                  <th className={th} scope="col">Publish date</th>
                  <th className={th} scope="col">Last edit</th>
                  <th className={`${th} text-right`} scope="col">Words</th>
                  <th className={`${th} text-right`} scope="col">Checklist</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className={`${td} max-w-sm`}>
                      <Link className="font-semibold text-ink hover:text-rust" href={`/admin/news/${row.id}`}>
                        {row.title}
                      </Link>
                      <span className={`block font-mono ${muted}`}>/news/{row.slug}</span>
                      <span className={`block ${muted}`}>
                        {categoryLabel(row.category || null)}
                        {row.cmsSource ? ' · From the CMS' : ''}
                      </span>
                    </td>
                    <td className={td}>
                      <span className={STATE_TONE[row.state]}>{STATE_LABELS[row.state]}</span>
                    </td>
                    <td className={`${td} whitespace-nowrap`}>{row.publishedAt ? formatDateTime(row.publishedAt) : '-'}</td>
                    <td className={`${td} whitespace-nowrap`}>{formatDateTime(row.updatedAt)}</td>
                    <td className={`${td} text-right tabular-nums`}>{formatNumber(row.words)}</td>
                    <td className={`${td} text-right whitespace-nowrap tabular-nums`}>
                      <span className={row.checks === CHECK_COUNT ? 'text-msg-ok' : ''}>
                        {row.checks} of {CHECK_COUNT}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
