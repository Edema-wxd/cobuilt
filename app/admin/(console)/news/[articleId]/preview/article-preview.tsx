'use client';

import Link from 'next/link';
import ArticleView from '../../../../../../components/news/ArticleView';
import { postState } from '@/lib/news/post';
import type { EditorPost } from '@/lib/repositories/news-posts';
import { PageHeader, StateBox, formatDateTime, panel, useResource } from '../../../../kit';

/**
 * The saved article exactly as readers will see it: the public page's own
 * view, without its structured data (docs/news-publishing.md).
 */
export default function ArticlePreview({ articleId }: { articleId: string }) {
  const article = useResource<EditorPost>(`/api/admin/news/${articleId}`);

  if (!article.data) {
    return (
      <>
        <PageHeader label="News" title="Preview" />
        <section className={panel} aria-busy={article.loading}>
          <StateBox loading={article.loading} error={article.error} onRetry={article.reload} />
        </section>
      </>
    );
  }

  const post = article.data;
  const state = postState(post.publishedAt);
  const note =
    state === 'draft'
      ? 'Preview of a draft. Readers cannot see it.'
      : state === 'scheduled'
        ? `Preview of a scheduled article. It goes live ${formatDateTime(post.publishedAt)}.`
        : 'Preview of the saved article. It is live.';

  return (
    <div className="flex flex-col gap-0">
      <div
        className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border border-rust bg-[#fff4e5] px-4 py-3 text-[0.875rem] text-ink"
        role="status"
      >
        <span>{note} Unsaved changes in the editor are not shown.</span>
        <Link className="text-rust underline" href={`/admin/news/${post.id}`}>
          Back to the editor
        </Link>
      </div>
      <div className="border border-t-0 border-zinc-300">
        <ArticleView post={post} related={[]} preview />
      </div>
    </div>
  );
}
