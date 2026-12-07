'use client';

import { useRef, useState } from 'react';
import { genUploader } from 'uploadthing/client';
import type { UploadRouter } from '@/lib/storage/uploadthing';
import { applyFormat, insertImage } from '@/lib/news/format';
import type { Edit, Format } from '@/lib/news/format';
import type { RenderedPost } from '@/lib/news/markdown';
import { LIMITS } from '@/lib/news/post';
import { ApiFailure, api, authHeaders } from '../../auth-client';
import { muted } from '../../kit';
import { textarea } from '../../form-kit';

/**
 * The article body: Write and Preview tabs, a Markdown toolbar with
 * shortcuts, and images and .md files dropped onto it (docs/news-publishing.md).
 *
 * Toolbar edits go through `document.execCommand('insertText')` so they land
 * on the textarea's own undo stack and ⌘Z takes them back. It is deprecated,
 * and still the only way to do that; where it is missing the value is set
 * directly, and undo skips that step.
 */

const { uploadFiles } = genUploader<UploadRouter>({ package: 'uploadthing' });

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const IMAGE_MAX = 4 * 1024 * 1024;

/** Uploads an image for an article and returns its address. Checks type and size first. */
export async function uploadArticleImage(file: File): Promise<string> {
  if (!IMAGE_TYPES.includes(file.type)) throw new ApiFailure(0, 'Use a PNG, JPEG or WebP image. SVG is not accepted.');
  if (file.size > IMAGE_MAX) throw new ApiFailure(0, 'The image is over 4 MB. Export a smaller copy.');
  let uploaded;
  try {
    uploaded = await uploadFiles('newsImage', { files: [file], headers: await authHeaders() });
  } catch (failure) {
    const text = failure instanceof Error ? failure.message : '';
    throw new ApiFailure(0, text || 'The upload failed. Check your connection, then try again.');
  }
  const key = uploaded[0]?.key;
  if (!key) throw new ApiFailure(0, 'Storage did not return the file.');
  const image = await api<{ url: string }>('/api/admin/news/images', { method: 'POST', json: { fileKey: key, name: file.name } });
  return image.url;
}

const TOOLS: { format: Format; label: string; title: string }[] = [
  { format: 'h2', label: 'H2', title: 'Section heading (##)' },
  { format: 'h3', label: 'H3', title: 'Subheading (###)' },
  { format: 'bold', label: 'B', title: 'Bold (Ctrl or ⌘ + B)' },
  { format: 'italic', label: 'I', title: 'Italic (Ctrl or ⌘ + I)' },
  { format: 'link', label: 'Link', title: 'Link (Ctrl or ⌘ + K)' },
  { format: 'list', label: '• List', title: 'Bulleted list' },
  { format: 'numbered', label: '1. List', title: 'Numbered list' },
  { format: 'quote', label: 'Quote', title: 'Quote' },
  { format: 'table', label: 'Table', title: 'Table' },
];

const toolButton =
  'inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center border border-zinc-300 bg-white px-2.5 text-[0.813rem] text-ink transition-transform duration-150 hover:border-ink active:scale-97 disabled:cursor-not-allowed disabled:opacity-50';

function isMarkdownFile(file: File): boolean {
  return /\.(md|markdown|txt)$/i.test(file.name);
}

export default function MarkdownField({
  value,
  onChange,
  rendered,
  title,
  excerpt,
  onImportFile,
}: {
  value: string;
  onChange: (value: string) => void;
  rendered: RenderedPost;
  title: string;
  excerpt: string;
  onImportFile: (file: File) => void;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function apply(edit: Edit): void {
    const element = area.current;
    if (!element) {
      onChange(edit.value);
      return;
    }
    const current = element.value;
    let start = 0;
    while (start < current.length && start < edit.value.length && current[start] === edit.value[start]) start += 1;
    let endOld = current.length;
    let endNew = edit.value.length;
    while (endOld > start && endNew > start && current[endOld - 1] === edit.value[endNew - 1]) {
      endOld -= 1;
      endNew -= 1;
    }
    const replacement = edit.value.slice(start, endNew);
    element.focus();
    element.setSelectionRange(start, endOld);
    let done = false;
    try {
      done =
        typeof document.execCommand === 'function' &&
        document.execCommand(replacement ? 'insertText' : 'delete', false, replacement);
    } catch {
      done = false;
    }
    if (!done || element.value !== edit.value) onChange(edit.value);
    element.setSelectionRange(edit.selection.start, edit.selection.end);
  }

  function format(kind: Format): void {
    const element = area.current;
    const selection = element ? { start: element.selectionStart, end: element.selectionEnd } : { start: value.length, end: value.length };
    apply(applyFormat(element?.value ?? value, selection, kind));
  }

  async function upload(file: File): Promise<void> {
    setError(null);
    setUploading(true);
    try {
      const url = await uploadArticleImage(file);
      // At the cursor as it is now: the editor may have kept typing.
      const element = area.current;
      const at = element ? element.selectionStart : value.length;
      apply(insertImage(element?.value ?? value, at, url));
    } catch (failure) {
      setError(failure instanceof ApiFailure ? failure.message : 'The upload failed.');
    } finally {
      setUploading(false);
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>): void {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
    const key = event.key.toLowerCase();
    const kind = key === 'b' ? 'bold' : key === 'i' ? 'italic' : key === 'k' ? 'link' : null;
    if (!kind) return;
    event.preventDefault();
    format(kind);
  }

  function onDrop(event: React.DragEvent<HTMLTextAreaElement>): void {
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (!file) return;
    event.preventDefault();
    if (isMarkdownFile(file)) onImportFile(file);
    else void upload(file);
  }

  const imagePicker = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div role="tablist" aria-label="Body" className="flex">
          {(['write', 'preview'] as const).map((name) => (
            <button
              key={name}
              id={`body-tab-${name}`}
              role="tab"
              type="button"
              aria-selected={tab === name}
              aria-controls={`body-panel-${name}`}
              className={`min-h-target cursor-pointer border-b-2 px-4 text-[0.875rem] ${
                tab === name ? 'border-orange font-semibold text-ink' : 'border-transparent text-zinc-600 hover:text-ink'
              }`}
              onClick={() => setTab(name)}
            >
              {name === 'write' ? 'Write' : 'Preview'}
            </button>
          ))}
        </div>
        <span className="text-[0.813rem] text-zinc-600 tabular-nums" aria-live="polite">
          {rendered.words.toLocaleString('en-GB')} words, {rendered.readingMinutes} min read
        </span>
      </div>

      <div id="body-panel-write" role="tabpanel" aria-labelledby="body-tab-write" hidden={tab !== 'write'} className="flex flex-col gap-2">
        <div role="toolbar" aria-label="Formatting" aria-controls="n-body" className="flex flex-wrap gap-1.5">
          {TOOLS.map((tool) => (
            <button
              key={tool.format}
              type="button"
              className={`${toolButton} ${tool.format === 'bold' ? 'font-bold' : tool.format === 'italic' ? 'italic' : ''}`}
              title={tool.title}
              aria-label={tool.title}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => format(tool.format)}
            >
              {tool.label}
            </button>
          ))}
          <button
            type="button"
            className={toolButton}
            title="Upload an image (PNG, JPEG or WebP, up to 4 MB)"
            disabled={uploading}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => imagePicker.current?.click()}
          >
            {uploading ? 'Uploading…' : 'Image'}
          </button>
          <input
            ref={imagePicker}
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
        <label className="sr-only" htmlFor="n-body">
          Body
        </label>
        <textarea
          id="n-body"
          ref={area}
          className={`${textarea} h-[68vh] min-h-80 resize-y font-mono text-[0.875rem] leading-[1.7] sm:text-[0.875rem] ${
            dragging ? 'border-dashed border-ink' : ''
          }`}
          maxLength={LIMITS.bodyMd}
          spellCheck
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes('Files')) {
              event.preventDefault();
              setDragging(true);
            }
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          aria-describedby="n-body-hint"
        />
        {error ? (
          <p className="text-[0.813rem] text-msg-bad" role="alert">
            {error}
          </p>
        ) : null}
        <p id="n-body-hint" className={muted}>
          Markdown: ## for sections, **bold**, [links](https://…), - lists, &gt; quotes, tables. HTML is shown as text,
          never run. The headline is the page&rsquo;s one # heading, so start sections at ##. Drop a .md file here to
          import it, or an image to upload it.
        </p>
      </div>

      <div id="body-panel-preview" role="tabpanel" aria-labelledby="body-tab-preview" hidden={tab !== 'preview'}>
        <div className="post-sheet border border-zinc-300 px-5 py-8 sm:px-10">
          <h1 className="max-w-[22ch] text-[length:clamp(1.75rem,3.4vw,2.6rem)] leading-[1.05] font-normal tracking-[-0.02em]">
            {title || 'Headline'}
          </h1>
          {excerpt ? <p className="mt-4 max-w-[46ch] text-[1.0625rem] leading-[1.55] text-[color:var(--paper-soft)]">{excerpt}</p> : null}
          <div
            className="post-body mt-8 max-w-[46rem]"
            // The same safe renderer as the public page.
            dangerouslySetInnerHTML={{ __html: rendered.html || '<p>Nothing written yet.</p>' }}
          />
        </div>
      </div>
    </div>
  );
}
