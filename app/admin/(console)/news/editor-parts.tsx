'use client';

import type { ReactNode } from 'react';
import type { Check, CheckGroup } from '@/lib/news/seo';
import { CHECK_COUNT, passedCount } from '@/lib/news/seo';
import { NEWS_PATH, SITE_HOST, SITE_NAME } from '@/lib/news/site';
import { btnSmall, muted } from '../../kit';
import { fieldLabel, input, textarea } from '../../form-kit';

/**
 * The article editor's widgets: counters, the sidebar's collapsible panels,
 * row lists, the checklist and the search and share previews
 * (docs/news-publishing.md).
 */

/**
 * Neutral normally, amber outside the target range ("worth a look", not
 * wrong), the error colour only past the hard limit a save would refuse.
 */
export function Counter({
  value,
  max,
  target,
  unit = '',
  id,
}: {
  value: number;
  max?: number;
  target?: readonly [number, number];
  unit?: string;
  id?: string;
}) {
  const over = max !== undefined && value > max;
  const off = target !== undefined && value > 0 && (value < target[0] || value > target[1]);
  const tone = over ? 'text-msg-bad font-semibold' : off ? 'text-rust' : 'text-zinc-600';
  return (
    <span id={id} className={`text-[0.75rem] tabular-nums ${tone}`}>
      {value}
      {max !== undefined ? `/${max}` : ''}
      {unit ? ` ${unit}` : ''}
      {target ? <span className="text-zinc-500"> (aim for {target[0]}–{target[1]})</span> : null}
    </span>
  );
}

/** A labelled control with a counter beside the label. */
export function CountedField({
  id,
  label,
  counter,
  hint,
  children,
}: {
  id: string;
  label: string;
  counter?: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.75">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label className={fieldLabel} htmlFor={id}>
          {label}
        </label>
        {counter}
      </div>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className={muted}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** One sidebar panel: a disclosure with a title, a one-line description and its fields. */
export function Panel({
  title,
  description,
  open = true,
  children,
}: {
  title: string;
  description: string;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details className="faq group border border-zinc-300 bg-white" open={open}>
      <summary className="flex min-h-target items-start justify-between gap-3 px-4 py-3">
        <span className="flex flex-col gap-0.5">
          <span className="text-[0.938rem] font-medium text-ink">{title}</span>
          <span className="text-[0.781rem] leading-[1.45] text-zinc-600">{description}</span>
        </span>
        <span className="plus mt-0.5 text-[1.125rem] leading-none text-rust" aria-hidden="true">
          +
        </span>
      </summary>
      <div className="flex flex-col gap-4 border-t border-line px-4 py-4">{children}</div>
    </details>
  );
}

/** Add, remove and reorder rows, up to a maximum. */
export function RowList<T>({
  label,
  rows,
  max,
  blank,
  onChange,
  render,
  addLabel,
}: {
  label: string;
  rows: T[];
  max: number;
  blank: () => T;
  onChange: (rows: T[]) => void;
  render: (row: T, index: number, update: (row: T) => void) => ReactNode;
  addLabel: string;
}) {
  const move = (from: number, to: number) => {
    const next = [...rows];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    onChange(next);
  };
  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className={`${fieldLabel} mb-1.5`}>{label}</legend>
      {rows.map((row, index) => (
        <div key={index} className="flex flex-col gap-2 border-l-2 border-zinc-300 pl-3">
          {render(row, index, (next) => onChange(rows.map((item, i) => (i === index ? next : item))))}
          <div className="flex flex-wrap gap-1.5">
            <button
              className={`${btnSmall} min-h-9 px-2.5`}
              type="button"
              disabled={index === 0}
              onClick={() => move(index, index - 1)}
              aria-label={`Move ${label.toLowerCase()} ${index + 1} up`}
            >
              Up
            </button>
            <button
              className={`${btnSmall} min-h-9 px-2.5`}
              type="button"
              disabled={index === rows.length - 1}
              onClick={() => move(index, index + 1)}
              aria-label={`Move ${label.toLowerCase()} ${index + 1} down`}
            >
              Down
            </button>
            <button
              className={`${btnSmall} min-h-9 px-2.5`}
              type="button"
              onClick={() => onChange(rows.filter((_, i) => i !== index))}
              aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
            >
              Remove
            </button>
          </div>
        </div>
      ))}
      {rows.length < max ? (
        <button className={`${btnSmall} self-start`} type="button" onClick={() => onChange([...rows, blank()])}>
          {addLabel}
        </button>
      ) : (
        <p className={muted}>That is the most this article can carry ({max}).</p>
      )}
    </fieldset>
  );
}

export const smallInput = `${input} sm:text-[0.875rem]`;
export const smallTextarea = `${textarea} min-h-20 sm:text-[0.875rem]`;

const GROUPS: CheckGroup[] = ['Search', 'Answer engines', 'Readers'];

export function ChecklistPanel({ checks }: { checks: Check[] }) {
  const passed = passedCount(checks);
  return (
    <Panel
      title="Checklist"
      description="What helps an article be found, answered from and quoted. Guidance only: nothing here stops a publish."
    >
      <div className="flex flex-col gap-1.5">
        <p className="text-[0.875rem] font-medium text-ink" role="status">
          {passed} of {CHECK_COUNT} checks pass
        </p>
        <div className="h-1 w-full bg-zinc-200" aria-hidden="true">
          <div className="h-1 bg-orange" style={{ width: `${(passed / CHECK_COUNT) * 100}%` }} />
        </div>
      </div>
      {GROUPS.map((group) => (
        <div key={group} className="flex flex-col gap-2">
          <p className={fieldLabel}>{group}</p>
          <ul className="flex flex-col gap-2.5">
            {checks
              .filter((check) => check.group === group)
              .map((check) => (
                <li key={check.label} className="flex gap-2.5">
                  <span
                    className={`mt-0.5 flex size-4.5 flex-none items-center justify-center text-[0.75rem] ${
                      check.pass ? 'bg-msg-ok text-white' : 'border-2 border-rust'
                    }`}
                    aria-hidden="true"
                  >
                    {check.pass ? '✓' : ''}
                  </span>
                  <span className="flex flex-col">
                    <span className="text-[0.844rem] leading-[1.4] text-ink">
                      <span className="sr-only">{check.pass ? 'Passes: ' : 'Needs work: '}</span>
                      {check.label}
                    </span>
                    <span className="text-[0.781rem] leading-[1.4] text-zinc-600">{check.detail}</span>
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </Panel>
  );
}

/** How the article appears in a Google result. */
export function GooglePreview({ title, description, slug }: { title: string; description: string; slug: string }) {
  return (
    <div className="flex flex-col gap-1 border border-line bg-white p-3.5" aria-label="Search result preview">
      <div className="flex items-center gap-2.5">
        <span className="flex size-7 items-center justify-center rounded-full bg-ink text-[0.625rem] font-bold text-orange" aria-hidden="true">
          CB
        </span>
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="text-[0.813rem] text-[#202124]">{SITE_NAME}</span>
          <span className="truncate text-[0.75rem] text-[#4d5156]">
            https://{SITE_HOST} › {NEWS_PATH.slice(1)} › {slug || '…'}
          </span>
        </span>
      </div>
      <p className="truncate text-[1.125rem] leading-[1.3] text-[#1a0dab]">{title}</p>
      <p className="line-clamp-2 text-[0.813rem] leading-[1.5] text-[#4d5156]">
        {description || 'No description yet. Search engines will pick a line from the article instead.'}
      </p>
    </div>
  );
}

/** How a shared link looks: the social image, or the generated card in outline. */
export function SocialPreview({
  image,
  title,
  description,
  category,
}: {
  image: string;
  title: string;
  description: string;
  category: string;
}) {
  return (
    <div className="overflow-hidden border border-line bg-white" aria-label="Shared link preview">
      {image ? (
        // A preview of an address the editor typed: not for the optimiser.
        <img src={image} alt="" className="aspect-[1.91/1] w-full object-cover" />
      ) : (
        <div className="flex aspect-[1.91/1] w-full flex-col justify-between bg-ink p-4 text-white">
          <span className="text-[0.625rem] font-semibold uppercase tracking-[0.18em] text-orange-on-dark">
            News{category ? ` · ${category}` : ''}
          </span>
          <span className="line-clamp-3 text-[1rem] leading-[1.2]">{title || 'Headline'}</span>
          <span className="text-[0.625rem] text-zinc-400">Generated card</span>
        </div>
      )}
      <div className="flex flex-col gap-0.5 px-3 py-2.5">
        <span className="text-[0.688rem] uppercase text-zinc-500">{SITE_HOST}</span>
        <span className="line-clamp-1 text-[0.875rem] font-semibold text-ink">{title || 'Headline'}</span>
        <span className="line-clamp-2 text-[0.781rem] text-zinc-600">{description}</span>
      </div>
    </div>
  );
}
