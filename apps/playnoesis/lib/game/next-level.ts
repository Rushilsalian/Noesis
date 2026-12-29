/** Where the debrief's next button goes: the following level, or the level list after the last. */
export function nextLevel(mode: string, datasets: readonly { slug: string; name: string }[], slug: string) {
  const next = datasets[datasets.findIndex((d) => d.slug === slug) + 1];
  return next ? { href: `${mode}/${next.slug}`, label: `Next level · ${next.name}` } : { href: mode, label: 'All levels' };
}
