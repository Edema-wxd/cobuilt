'use client';

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FrontmatterError,
  MARKDOWN_TEMPLATE,
  MAX_FILE_BYTES,
  readMarkdownFile,
  writeMarkdownFile,
} from '@/lib/news/frontmatter';
import { asMarkdown, renderMarkdown } from '@/lib/news/markdown';
import { EMPTY_POST, LIMITS, STATE_LABELS, TARGETS, countWords, postState, slugify } from '@/lib/news/post';
import type { PostFields, PostIntent } from '@/lib/news/post';
import { auditPost, sectionLabel } from '@/lib/news/seo';
import { NEWS_PATH, SITE_NAME } from '@/lib/news/site';
import type { EditorPost } from '@/lib/repositories/news-posts';
import { ApiFailure, api } from '../../auth-client';
import { useSession } from '../console-shell';
import { PageHeader, StateBox, btnSmall, btnSmallDanger, btnSmallOrange, formatDateTime, muted, panel, useResource } from '../../kit';
import { checkbox, checkboxRow, fieldLabel, fromWatInput, input, selectInput, textarea, toWatInput, useUnsavedChanges } from '../../form-kit';
import {
  ChecklistPanel,
  CountedField,
  Counter,
  GooglePreview,
  Panel,
  RowList,
  SocialPreview,
  smallInput,
  smallTextarea,
} from './editor-parts';
import MarkdownField from './markdown-field';
import { LibraryButton, uploadLibraryImage } from '../media/library';
import type { LibraryImage } from '../media/library';
import { CATEGORY_LABELS, STATE_TONE, categoryLabel, downloadText } from './news-list';

/**
 * Write, check and publish an article (docs/news-publishing.md).
 *
 * The main column is the article: headline, address, summary, an import box
 * and the Markdown body. The sidebar publishes it, runs the 18-point
 * checklist as you type, and holds the fields search engines, answer engines
 * and shares read. Every save sends the whole article to
 * `/api/admin/news[/id]` with what the pressed button means: save, publish or
 * unpublish. Ctrl or ⌘ + S saves from anywhere on the page.
 */

/** List fields are edited as comma-separated text and become lists on save. */
type FormState = Omit<PostFields, 'keywords' | 'tags' | 'about'> & { keywords: string; tags: string; about: string };

function formOf(post: PostFields): FormState {
  return { ...post, keywords: post.keywords.join(', '), tags: post.tags.join(', '), about: post.about.join(', ') };
}

const commaList = (text: string) =>
  text
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

function postOf(form: FormState): PostFields {
  return { ...form, keywords: commaList(form.keywords), tags: commaList(form.tags), about: commaList(form.about) };
}

const FLASH_KEY = 'cobuilt-news-flash';

export default function NewsEditor({ articleId }: { articleId: string | null }) {
  const article = useResource<EditorPost>(articleId ? `/api/admin/news/${articleId}` : null);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    const stored = window.sessionStorage.getItem(FLASH_KEY);
    if (stored) {
      setFlash(stored);
      window.sessionStorage.removeItem(FLASH_KEY);
    }
  }, []);

  if (articleId && !article.data) {
    return (
      <>
        <PageHeader label="News" title="Edit article" />
        <section className={panel} aria-busy={article.loading}>
          <StateBox loading={article.loading} error={article.error} onRetry={article.reload} />
        </section>
      </>
    );
  }

  return (
    <ArticleForm
      key={article.data?.updatedAt ?? 'new'}
      article={article.data}
      flash={flash}
      onSaved={(saved, message) => {
        setFlash(message);
        article.setData(() => saved);
      }}
    />
  );
}

interface ImportNote {
  file: string;
  filled: string[];
  warnings: string[];
  undo: { form: FormState; publishAt: string };
}

function ArticleForm({
  article,
  flash,
  onSaved,
}: {
  article: EditorPost | null;
  flash: string | null;
  onSaved: (saved: EditorPost, message: string) => void;
}) {
  const router = useRouter();
  const { can } = useSession();
  const loaded = useMemo(() => formOf(article ?? EMPTY_POST), [article]);
  const loadedDate = article?.publishedAt ?? article?.heldPublishedAt ?? null;
  const loadedPublishAt = loadedDate ? toWatInput(loadedDate) : '';

  const [form, setForm] = useState<FormState>(loaded);
  const [publishAt, setPublishAt] = useState(loadedPublishAt);
  const [markUpdated, setMarkUpdated] = useState(false);
  const [slugTouched, setSlugTouched] = useState(Boolean(article));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(flash ? { text: flash, bad: false } : null);
  const [importNote, setImportNote] = useState<ImportNote | null>(null);
  const [coverBusy, setCoverBusy] = useState<string | null>(null);
  const importPicker = useRef<HTMLInputElement>(null);

  const state = postState(article?.publishedAt ?? null);
  const dirty = JSON.stringify(form) !== JSON.stringify(loaded) || publishAt !== loadedPublishAt || markUpdated;
  useUnsavedChanges(dirty && !saving);

  const post = useMemo(() => postOf(form), [form]);
  const deferredPost = useDeferredValue(post);
  const rendered = useMemo(() => renderMarkdown(asMarkdown(deferredPost.bodyMd)), [deferredPost.bodyMd]);
  const checks = useMemo(() => auditPost(deferredPost, rendered), [deferredPost, rendered]);

  const future = publishAt ? new Date(fromWatInput(publishAt)).getTime() > Date.now() : false;
  const canPublish = can('news:publish');
  const canDelete = can('news:delete');

  function set<K extends keyof FormState>(key: K, value: FormState[K]): void {
    setForm((current) => {
      const next = { ...current, [key]: value };
      if (key === 'title' && !slugTouched && typeof value === 'string') next.slug = slugify(value);
      return next;
    });
    setMessage(null);
  }

  const save = useCallback(
    async (intent: PostIntent): Promise<void> => {
      if (saving) return;
      if (intent === 'unpublish') {
        const question =
          state === 'scheduled'
            ? 'Cancel the schedule and make this a draft again?'
            : "Unpublish this article? Its address will show the site's 404 until you publish it again.";
        if (!window.confirm(question)) return;
      }
      setMessage(null);
      setSaving(true);
      try {
        const body = {
          post: postOf(form),
          intent,
          // Sent only when changed, so saving never moves a date by accident.
          publishAt: publishAt && publishAt !== loadedPublishAt ? fromWatInput(publishAt) : '',
          markUpdated,
        };
        if (!article) {
          const created = await api<{ post: EditorPost; message: string }>('/api/admin/news', { method: 'POST', json: body });
          window.sessionStorage.setItem(FLASH_KEY, created.message);
          router.replace(`/admin/news/${created.post.id}`);
          return;
        }
        const saved = await api<{ post: EditorPost; message: string }>(`/api/admin/news/${article.id}`, {
          method: 'PUT',
          json: body,
        });
        onSaved(saved.post, saved.message);
      } catch (failure) {
        setMessage({ text: failure instanceof ApiFailure ? failure.message : 'No connection to the server.', bad: true });
        setSaving(false);
      }
    },
    [saving, state, form, publishAt, loadedPublishAt, markUpdated, article, router, onSaved],
  );

  // Ctrl or ⌘ + S saves from anywhere on the page: no animation, only the result.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void save('save');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save]);

  async function remove(): Promise<void> {
    if (!article) return;
    if (!window.confirm('Delete this draft? It cannot be brought back.')) return;
    setSaving(true);
    try {
      await api<void>(`/api/admin/news/${article.id}`, { method: 'DELETE' });
      router.replace('/admin/news');
    } catch (failure) {
      setMessage({ text: failure instanceof ApiFailure ? failure.message : 'No connection to the server.', bad: true });
      setSaving(false);
    }
  }

  async function importFile(file: File): Promise<void> {
    setMessage(null);
    if (file.size > MAX_FILE_BYTES) {
      setMessage({ text: `“${file.name}” is over ${MAX_FILE_BYTES / 1024} KB.`, bad: true });
      return;
    }
    try {
      const read = readMarkdownFile(await file.text());
      const undo = { form, publishAt };
      // What the file says wins; what it leaves out stays as it was.
      const next: FormState = { ...form };
      for (const [key, value] of Object.entries(read.fields) as [keyof PostFields, unknown][]) {
        (next as Record<string, unknown>)[key] =
          key === 'keywords' || key === 'tags' || key === 'about' ? (value as string[]).join(', ') : value;
      }
      if (!read.fields.slug && !slugTouched) next.slug = slugify(next.title);
      setForm(next);
      if (read.publishedAt) setPublishAt(toWatInput(read.publishedAt));
      setImportNote({ file: file.name, filled: read.filled, warnings: read.warnings, undo });
    } catch (failure) {
      setMessage({
        text: failure instanceof FrontmatterError ? `${file.name}: ${failure.message}` : `${file.name} could not be read.`,
        bad: true,
      });
    }
  }

  async function uploadInto(key: 'coverUrl' | 'ogImageUrl', file: File): Promise<void> {
    setCoverBusy(key);
    setMessage(null);
    try {
      set(key, await uploadLibraryImage(file));
    } catch (failure) {
      setMessage({ text: failure instanceof ApiFailure ? failure.message : 'The upload failed.', bad: true });
    } finally {
      setCoverBusy(null);
    }
  }

  const statusLine = !article
    ? 'New draft, not saved yet'
    : state === 'draft'
      ? 'Draft'
      : state === 'scheduled'
        ? `Scheduled for ${formatDateTime(article.publishedAt)}`
        : `Published ${formatDateTime(article.publishedAt)}`;
  const statusBar = state === 'published' ? 'bg-msg-ok' : state === 'scheduled' ? 'bg-rust' : 'bg-zinc-400';
  const description = form.metaDescription || form.excerpt;
  const seoTitleShown = form.seoTitle || `${form.title} · ${SITE_NAME}`;
  const answerWords = countWords(form.answer);
  const categories =
    form.category && !(form.category in CATEGORY_LABELS)
      ? { ...CATEGORY_LABELS, [form.category]: categoryLabel(form.category) }
      : CATEGORY_LABELS;

  return (
    <>
      <PageHeader label="News" title={article ? article.title : 'New article'}>
        {article ? (
          <>
            <span className={STATE_TONE[state]}>{STATE_LABELS[state]}</span> · last saved {formatDateTime(article.updatedAt)}
            {article.cmsSource ? ` · Synced from the CMS (${article.cmsSource}): edits here are overwritten by the next sync.` : ''}
          </>
        ) : (
          'Saved as a draft until you publish it. You are recorded as its creator.'
        )}
      </PageHeader>

      <form
        className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]"
        onSubmit={(event) => {
          event.preventDefault();
          void save('save');
        }}
      >
        <div className="flex min-w-0 flex-col gap-6">
          <section className={`${panel} flex flex-col gap-5 px-5 py-5`} aria-label="Article">
            <CountedField
              id="n-title"
              label="Headline"
              counter={<Counter value={form.title.length} max={LIMITS.title} />}
              hint="The headline readers see. It is also the search title unless you set one."
            >
              <textarea
                id="n-title"
                className="min-h-14 w-full resize-none border-0 border-b border-zinc-400 bg-transparent px-0 py-1 text-[length:clamp(1.6rem,3vw,2.2rem)] leading-[1.15] text-ink [field-sizing:content] focus:border-ink focus:outline-none"
                rows={1}
                required
                value={form.title}
                onChange={(event) => set('title', event.target.value.replace(/\s*\n\s*/g, ' '))}
                aria-describedby="n-title-hint"
              />
            </CountedField>

            <CountedField
              id="n-slug"
              label="Address"
              counter={<Counter value={form.slug.length} max={LIMITS.slug} />}
              hint={
                article?.everPublished
                  ? 'Changing it keeps the old address working: it redirects here.'
                  : 'Lower-case words and hyphens. Short and keyword-led reads best in search.'
              }
            >
              <div className="flex">
                <span className="inline-flex items-center border border-r-0 border-zinc-500 bg-zinc-100 px-3 font-mono text-[0.813rem] text-zinc-600">
                  {NEWS_PATH}/
                </span>
                <input
                  id="n-slug"
                  className={`${input} font-mono sm:text-[0.875rem]`}
                  required
                  maxLength={LIMITS.slug}
                  value={form.slug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    set('slug', event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'));
                  }}
                  onBlur={() => set('slug', slugify(form.slug))}
                  aria-describedby="n-slug-hint"
                />
              </div>
            </CountedField>

            <CountedField
              id="n-excerpt"
              label="Summary"
              counter={<Counter value={form.excerpt.length} max={LIMITS.excerpt} target={TARGETS.excerpt} />}
              hint="One or two sentences under the headline, and on the news index. The search description falls back to it."
            >
              <textarea
                id="n-excerpt"
                className={`${textarea} min-h-20`}
                rows={2}
                value={form.excerpt}
                onChange={(event) => set('excerpt', event.target.value)}
                aria-describedby="n-excerpt-hint"
              />
            </CountedField>

            <div className="flex flex-col gap-2 border border-dashed border-zinc-400 px-4 py-3.5">
              <div className="flex flex-wrap items-center gap-3">
                <button className={btnSmall} type="button" onClick={() => importPicker.current?.click()}>
                  Import a .md file
                </button>
                <button
                  className={`${btnSmall} border-transparent text-rust underline`}
                  type="button"
                  onClick={() => downloadText('article-template.md', MARKDOWN_TEMPLATE)}
                >
                  Download the template
                </button>
                <input
                  ref={importPicker}
                  className="sr-only"
                  type="file"
                  accept=".md,.markdown,.txt,text/markdown,text/plain"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) void importFile(file);
                  }}
                />
              </div>
              <p className={muted}>Fills every field its frontmatter names, and the body. Or drop the file on the body.</p>
              {importNote ? (
                <div className="flex flex-col gap-1.5 border-t border-line pt-2.5 text-[0.844rem]" role="status">
                  <p className="text-ink">
                    Filled from {importNote.file}: {importNote.filled.join(', ') || 'nothing'}.
                  </p>
                  {importNote.warnings.map((warning) => (
                    <p key={warning} className="text-rust">
                      {warning}
                    </p>
                  ))}
                  <div className="flex gap-2">
                    <button
                      className={btnSmall}
                      type="button"
                      onClick={() => {
                        setForm(importNote.undo.form);
                        setPublishAt(importNote.undo.publishAt);
                        setImportNote(null);
                      }}
                    >
                      Undo the import
                    </button>
                    <button className={btnSmall} type="button" onClick={() => setImportNote(null)}>
                      Dismiss
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            <MarkdownField
              value={form.bodyMd}
              onChange={(value) => set('bodyMd', value)}
              rendered={rendered}
              title={form.title}
              excerpt={form.excerpt}
              onImportFile={(file) => void importFile(file)}
            />
          </section>
        </div>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-6" aria-label="Publishing and search">
          <section className="flex flex-col gap-3.5 border border-zinc-300 bg-white px-4 py-4" aria-labelledby="publish-title">
            <div className="flex items-center justify-between gap-3">
              <h2 id="publish-title" className="text-[0.938rem] font-medium text-ink">
                Publish
              </h2>
              {dirty ? (
                <span className="flex items-center gap-1.5 text-[0.75rem] text-rust">
                  <span className="size-2 rounded-full bg-rust" aria-hidden="true" />
                  Unsaved changes
                </span>
              ) : null}
            </div>
            <p className="flex items-center gap-2.5 text-[0.875rem] text-ink">
              <span className={`h-4 w-1 ${statusBar}`} aria-hidden="true" />
              {statusLine}
            </p>

            {canPublish ? (
              <div className="flex flex-col gap-1.5">
                <label className={fieldLabel} htmlFor="n-date">
                  Publish date
                </label>
                <input
                  id="n-date"
                  className={`${input} sm:text-[0.875rem]`}
                  type="datetime-local"
                  value={publishAt}
                  onChange={(event) => setPublishAt(event.target.value)}
                  aria-describedby="n-date-hint"
                />
                <p id="n-date-hint" className={muted}>
                  Empty publishes now. A future date schedules it; it goes live on its own. West Africa Time.
                </p>
              </div>
            ) : null}

            {state === 'published' ? (
              <label className={`${checkboxRow} items-start`}>
                <input
                  className={`${checkbox} mt-0.5`}
                  type="checkbox"
                  checked={markUpdated}
                  onChange={(event) => setMarkUpdated(event.target.checked)}
                />
                <span className="flex flex-col">
                  Mark as updated today
                  <span className={muted}>
                    For a real change to what the article says. Readers and search engines see the new date; leave it off
                    for typo fixes.
                  </span>
                </span>
              </label>
            ) : null}

            <div className="flex flex-wrap gap-2">
              {state === 'draft' ? (
                <>
                  {canPublish ? (
                    <button className={btnSmallOrange} type="button" disabled={saving} onClick={() => void save('publish')}>
                      {future ? 'Schedule' : 'Publish'}
                    </button>
                  ) : null}
                  <button className={btnSmall} type="submit" disabled={saving}>
                    {saving ? 'Saving…' : 'Save draft'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    className={btnSmallOrange}
                    type="button"
                    disabled={saving || !canPublish}
                    onClick={() => void save('publish')}
                  >
                    {saving ? 'Saving…' : 'Update'}
                  </button>
                  {canPublish ? (
                    <button className={btnSmall} type="button" disabled={saving} onClick={() => void save('unpublish')}>
                      Unpublish
                    </button>
                  ) : null}
                </>
              )}
            </div>

            {message ? (
              <p className={`text-[0.813rem] ${message.bad ? 'text-msg-bad' : 'text-msg-ok'}`} role={message.bad ? 'alert' : 'status'}>
                {message.text}
              </p>
            ) : null}

            <p className={muted}>
              Ctrl or ⌘ + S {state === 'draft' ? 'saves the draft.' : 'saves and updates the live article.'}
            </p>
            {article ? (
              <p className="flex flex-wrap gap-x-3 gap-y-1 text-[0.813rem]">
                <a className="text-rust underline" href={`/admin/news/${article.id}/preview`} target="_blank" rel="noopener noreferrer">
                  Preview saved version
                </a>
                {state === 'published' ? (
                  <a className="text-rust underline" href={`${NEWS_PATH}/${article.slug}`} target="_blank" rel="noopener noreferrer">
                    View live
                  </a>
                ) : null}
                <button
                  className="cursor-pointer text-rust underline"
                  type="button"
                  onClick={() =>
                    downloadText(
                      `${form.slug || 'article'}.md`,
                      writeMarkdownFile(post, {
                        publishedAt: article.publishedAt ?? article.heldPublishedAt,
                        contentUpdatedAt: article.contentUpdatedAt,
                      }),
                    )
                  }
                >
                  Download .md
                </button>
              </p>
            ) : null}
          </section>

          <ChecklistPanel checks={checks} />

          <Panel title="Search" description="How the article appears in Google and Bing.">
            <GooglePreview title={seoTitleShown} description={description} slug={form.slug} />
            <CountedField
              id="n-seo-title"
              label="Search title"
              counter={<Counter value={form.seoTitle.length} max={LIMITS.seoTitle} target={TARGETS.seoTitle} />}
            >
              <input
                id="n-seo-title"
                className={smallInput}
                placeholder={`${form.title || 'Headline'} · ${SITE_NAME}`}
                value={form.seoTitle}
                onChange={(event) => set('seoTitle', event.target.value)}
              />
            </CountedField>
            <CountedField
              id="n-meta-description"
              label="Search description"
              counter={
                <Counter value={form.metaDescription.length} max={LIMITS.metaDescription} target={TARGETS.metaDescription} />
              }
            >
              <textarea
                id="n-meta-description"
                className={smallTextarea}
                value={form.metaDescription}
                onChange={(event) => set('metaDescription', event.target.value)}
              />
            </CountedField>
            <CountedField id="n-focus" label="Focus keyword" hint="The phrase you most want this article found for.">
              <input
                id="n-focus"
                className={smallInput}
                maxLength={LIMITS.focusKeyword}
                value={form.focusKeyword}
                onChange={(event) => set('focusKeyword', event.target.value)}
                aria-describedby="n-focus-hint"
              />
            </CountedField>
            <CountedField id="n-keywords" label="Keywords" hint="Separate with commas. Up to 12.">
              <input
                id="n-keywords"
                className={smallInput}
                value={form.keywords}
                onChange={(event) => set('keywords', event.target.value)}
                aria-describedby="n-keywords-hint"
              />
            </CountedField>
          </Panel>

          <Panel
            title="Answer engines"
            description="What Google’s answer boxes, voice assistants, ChatGPT and Perplexity quote. Shown at the top and bottom of the article."
          >
            <CountedField
              id="n-answer"
              label="Short answer"
              counter={<Counter value={answerWords} target={TARGETS.answerWords} unit="words" />}
              hint="A direct answer to the question in the headline."
            >
              <textarea
                id="n-answer"
                className={smallTextarea}
                maxLength={LIMITS.answer}
                value={form.answer}
                onChange={(event) => set('answer', event.target.value)}
                aria-describedby="n-answer-hint"
              />
            </CountedField>
            <RowList
              label="Key takeaways"
              rows={form.takeaways}
              max={LIMITS.takeaways}
              blank={() => ''}
              addLabel="Add a takeaway"
              onChange={(rows) => set('takeaways', rows)}
              render={(row, index, update) => (
                <textarea
                  aria-label={`Takeaway ${index + 1}`}
                  className={`${smallTextarea} min-h-14`}
                  maxLength={240}
                  value={row}
                  onChange={(event) => update(event.target.value)}
                />
              )}
            />
            <RowList
              label="Questions"
              rows={form.faq}
              max={LIMITS.faq}
              blank={() => ({ q: '', a: '' })}
              addLabel="Add a question"
              onChange={(rows) => set('faq', rows)}
              render={(row, index, update) => (
                <>
                  <input
                    aria-label={`Question ${index + 1}`}
                    placeholder="Question"
                    className={smallInput}
                    maxLength={200}
                    value={row.q}
                    onChange={(event) => update({ ...row, q: event.target.value })}
                  />
                  <textarea
                    aria-label={`Answer ${index + 1}`}
                    placeholder="Answer"
                    className={smallTextarea}
                    maxLength={1500}
                    value={row.a}
                    onChange={(event) => update({ ...row, a: event.target.value })}
                  />
                </>
              )}
            />
            <RowList
              label="Steps"
              rows={form.steps}
              max={LIMITS.steps}
              blank={() => ({ name: '', text: '' })}
              addLabel="Add a step"
              onChange={(rows) => set('steps', rows)}
              render={(row, index, update) => (
                <>
                  <input
                    aria-label={`Step ${index + 1}`}
                    placeholder="Step"
                    className={smallInput}
                    maxLength={120}
                    value={row.name}
                    onChange={(event) => update({ ...row, name: event.target.value })}
                  />
                  <textarea
                    aria-label={`What to do in step ${index + 1}`}
                    placeholder="What to do"
                    className={smallTextarea}
                    maxLength={1000}
                    value={row.text}
                    onChange={(event) => update({ ...row, text: event.target.value })}
                  />
                </>
              )}
            />
          </Panel>

          <Panel
            title="Sources"
            description="Where the facts come from. Cited articles are quoted more by generative engines, and readers trust them more."
          >
            <RowList
              label="Sources"
              rows={form.sources}
              max={LIMITS.sources}
              blank={() => ({ title: '', url: '', publisher: '' })}
              addLabel="Add a source"
              onChange={(rows) => set('sources', rows)}
              render={(row, index, update) => (
                <>
                  <input
                    aria-label={`Source ${index + 1} title`}
                    placeholder="Title"
                    className={smallInput}
                    maxLength={200}
                    value={row.title}
                    onChange={(event) => update({ ...row, title: event.target.value })}
                  />
                  <input
                    aria-label={`Source ${index + 1} address`}
                    placeholder="https://"
                    type="url"
                    inputMode="url"
                    className={`${smallInput} font-mono`}
                    maxLength={500}
                    value={row.url}
                    onChange={(event) => update({ ...row, url: event.target.value })}
                  />
                  <input
                    aria-label={`Source ${index + 1} publisher (optional)`}
                    placeholder="Publisher (optional)"
                    className={smallInput}
                    maxLength={120}
                    value={row.publisher}
                    onChange={(event) => update({ ...row, publisher: event.target.value })}
                  />
                </>
              )}
            />
          </Panel>

          <Panel
            title="Images and sharing"
            description="The cover leads the article. Shares use a generated card unless you set a social image."
          >
            <ImageField
              id="n-cover"
              label="Cover image"
              value={form.coverUrl}
              busy={coverBusy === 'coverUrl'}
              onChange={(value) => set('coverUrl', value)}
              onUpload={(file) => void uploadInto('coverUrl', file)}
              onPick={(image) => {
                set('coverUrl', image.url);
                // A description written for it elsewhere is a good start.
                if (image.alt && !form.coverAlt.trim()) set('coverAlt', image.alt);
              }}
            />
            <CountedField
              id="n-cover-alt"
              label="Cover description"
              counter={<Counter value={form.coverAlt.length} max={200} />}
              hint="What the image shows, for people who cannot see it. Needed to publish with a cover."
            >
              <input
                id="n-cover-alt"
                className={smallInput}
                value={form.coverAlt}
                onChange={(event) => set('coverAlt', event.target.value)}
                aria-describedby="n-cover-alt-hint"
              />
            </CountedField>
            <CountedField id="n-og-title" label="Social title" counter={<Counter value={form.ogTitle.length} max={120} />}>
              <input
                id="n-og-title"
                className={smallInput}
                placeholder={form.seoTitle || form.title}
                value={form.ogTitle}
                onChange={(event) => set('ogTitle', event.target.value)}
              />
            </CountedField>
            <CountedField
              id="n-og-description"
              label="Social description"
              counter={<Counter value={form.ogDescription.length} max={300} />}
            >
              <textarea
                id="n-og-description"
                className={smallTextarea}
                placeholder={description}
                value={form.ogDescription}
                onChange={(event) => set('ogDescription', event.target.value)}
              />
            </CountedField>
            <ImageField
              id="n-og-image"
              label="Social image"
              hint="1200 × 630 works everywhere. Empty uses the generated card."
              value={form.ogImageUrl}
              busy={coverBusy === 'ogImageUrl'}
              onChange={(value) => set('ogImageUrl', value)}
              onUpload={(file) => void uploadInto('ogImageUrl', file)}
              onPick={(image) => set('ogImageUrl', image.url)}
            />
            <SocialPreview
              image={form.ogImageUrl}
              title={form.ogTitle || form.seoTitle || form.title}
              description={form.ogDescription || description}
              category={sectionLabel(form)}
            />
          </Panel>

          <Panel
            title="Author and topics"
            description="A named author and clear topics help search engines judge who the advice comes from and what it covers."
          >
            <CountedField
              id="n-author"
              label="Author"
              hint={article?.accountName ? `Empty shows ${article.accountName}, who created the article.` : undefined}
            >
              <input
                id="n-author"
                className={smallInput}
                maxLength={80}
                value={form.authorName}
                onChange={(event) => set('authorName', event.target.value)}
                aria-describedby="n-author-hint"
              />
            </CountedField>
            <CountedField id="n-author-role" label="Author’s role">
              <input
                id="n-author-role"
                className={smallInput}
                maxLength={120}
                value={form.authorRole}
                onChange={(event) => set('authorRole', event.target.value)}
              />
            </CountedField>
            <CountedField id="n-author-url" label="Author page">
              <input
                id="n-author-url"
                className={`${smallInput} font-mono`}
                type="url"
                inputMode="url"
                placeholder="https://"
                maxLength={500}
                value={form.authorUrl}
                onChange={(event) => set('authorUrl', event.target.value)}
              />
            </CountedField>
            <CountedField id="n-category" label="Category" hint="Each category has its own row on /media and its own filter on /news.">
              <select
                id="n-category"
                className={`${selectInput} sm:text-[0.875rem]`}
                value={form.category}
                onChange={(event) => set('category', event.target.value)}
                aria-describedby="n-category-hint"
              >
                <option value="">None</option>
                {Object.entries(categories).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </CountedField>
            <CountedField
              id="n-tags"
              label="Tags"
              hint="Separate with commas. Articles sharing a tag are suggested after each other."
            >
              <input
                id="n-tags"
                className={smallInput}
                value={form.tags}
                onChange={(event) => set('tags', event.target.value)}
                aria-describedby="n-tags-hint"
              />
            </CountedField>
            <CountedField
              id="n-about"
              label="Topics"
              hint="The things the article is about, as a search engine would name them: places, organisations, standards."
            >
              <input
                id="n-about"
                className={smallInput}
                value={form.about}
                onChange={(event) => set('about', event.target.value)}
                aria-describedby="n-about-hint"
              />
            </CountedField>
          </Panel>

          <Panel title="Advanced" description="Usually left as they are." open={false}>
            <CountedField
              id="n-canonical"
              label="Canonical address"
              hint="Only if this article first appeared on another site."
            >
              <input
                id="n-canonical"
                className={`${smallInput} font-mono`}
                type="url"
                inputMode="url"
                placeholder="https://"
                maxLength={500}
                value={form.canonicalUrl}
                onChange={(event) => set('canonicalUrl', event.target.value)}
                aria-describedby="n-canonical-hint"
              />
            </CountedField>
            <label className={checkboxRow}>
              <input
                className={checkbox}
                type="checkbox"
                checked={form.noindex}
                onChange={(event) => set('noindex', event.target.checked)}
              />
              Hide from search (noindex)
            </label>
          </Panel>

          {article && state === 'draft' && canDelete ? (
            <button className={`${btnSmallDanger} self-start`} type="button" disabled={saving} onClick={() => void remove()}>
              Delete draft
            </button>
          ) : null}
          {!article ? (
            <Link className={`${btnSmall} self-start`} href="/admin/news">
              Cancel
            </Link>
          ) : null}
        </aside>
      </form>
    </>
  );
}

function ImageField({
  id,
  label,
  hint,
  value,
  busy,
  onChange,
  onUpload,
  onPick,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  busy: boolean;
  onChange: (value: string) => void;
  onUpload: (file: File) => void;
  onPick: (image: LibraryImage) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <CountedField id={id} label={label} hint={hint ?? 'Upload a PNG, JPEG or WebP up to 4 MB, choose one already on the site, or paste an https address.'}>
      {value ? (
        // A preview of the address as typed.
        <img src={value} alt="" className="aspect-[16/9] w-full border border-line object-cover" />
      ) : null}
      <input
        id={id}
        className={`${smallInput} font-mono`}
        inputMode="url"
        placeholder="https://"
        maxLength={500}
        value={value}
        onChange={(event) => onChange(event.target.value.trim())}
        aria-describedby={`${id}-hint`}
      />
      <div className="flex gap-2">
        <button className={btnSmall} type="button" disabled={busy} onClick={() => picker.current?.click()}>
          {busy ? 'Uploading…' : 'Upload'}
        </button>
        <LibraryButton label="From library" disabled={busy} onPick={onPick} />
        {value ? (
          <button className={btnSmall} type="button" onClick={() => onChange('')}>
            Remove
          </button>
        ) : null}
      </div>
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
          if (file) onUpload(file);
        }}
      />
    </CountedField>
  );
}
