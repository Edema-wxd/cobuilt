import type { Metadata } from 'next';
import ArticlePreview from './article-preview';

export const metadata: Metadata = { title: 'Preview article', robots: { index: false, follow: false } };

export default async function PreviewArticlePage({ params }: { params: Promise<{ articleId: string }> }) {
  const { articleId } = await params;
  return <ArticlePreview articleId={articleId} />;
}
