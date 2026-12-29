/**
 * Anchor id slugging shared by the content files and the page renderers.
 * `#feature-<anchorSlug(feature title)>` and `#faq-<anchorSlug(question)>` on product pages.
 * Rule: lowercase, every run of non-alphanumerics becomes one '-', trimmed of '-', cut to 60 chars
 * (and trimmed again after the cut).
 */
export function anchorSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}
