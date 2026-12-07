/**
 * The process graphic from the services copy: a row of steps, each a title
 * and a short label, joined by arrows, over a caption bar. "Land → Investment
 * → Development → Management" on /services, "Plan → Design → Build → Verify →
 * Handover" on a service page.
 *
 * It is an ordered list, so a screen reader hears the steps in order; the
 * arrows are drawn, not read. On a phone the steps stack and the arrows turn
 * downward.
 */

export interface ProcessGraphicStep {
  title: string;
  caption: string;
}

interface Props {
  steps: ProcessGraphicStep[];
  /** The bar under the steps. */
  caption?: string;
}

/** Columns from `md` up, by step count. Literal so Tailwind sees each class. */
const COLUMNS: Record<number, string> = {
  2: 'md:grid-cols-2',
  3: 'md:grid-cols-3',
  4: 'md:grid-cols-4',
  5: 'md:grid-cols-5',
  6: 'md:grid-cols-6',
};

export default function ProcessGraphic({ steps, caption }: Props) {
  if (steps.length === 0) return null;

  return (
    <div className="reveal flex flex-col border border-zinc-300 bg-white">
      <ol
        className={`grid grid-cols-1 ${COLUMNS[steps.length] ?? 'md:grid-cols-4'}`}
      >
        {steps.map((step, index) => (
          <li
            key={index}
            className="relative flex flex-col gap-1.5 border-b border-zinc-300 px-5 py-5 last:border-b-0 sm:px-6 sm:py-6 md:border-r md:border-b-0 md:last:border-r-0"
          >
            <span className="font-mono text-[0.719rem] tracking-[0.12em] text-rust">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="text-[1.125rem] leading-[1.3] font-normal text-ink">{step.title}</span>
            {step.caption ? (
              <span className="text-[0.781rem] leading-[1.5] tracking-[0.04em] text-zinc-600">
                {step.caption}
              </span>
            ) : null}
            {index < steps.length - 1 ? (
              <span
                className="absolute -bottom-3 left-5 z-1 flex size-6 items-center justify-center bg-orange text-[0.75rem] text-ink sm:left-6 md:top-1/2 md:-right-3 md:bottom-auto md:left-auto md:-translate-y-1/2"
                aria-hidden="true"
              >
                <span className="md:hidden">↓</span>
                <span className="max-md:hidden">→</span>
              </span>
            ) : null}
          </li>
        ))}
      </ol>
      {caption ? (
        <p className="border-t border-zinc-300 bg-ink px-5 py-3.5 text-[0.719rem] font-semibold tracking-[0.14em] text-white uppercase sm:px-6">
          {caption}
        </p>
      ) : null}
    </div>
  );
}
