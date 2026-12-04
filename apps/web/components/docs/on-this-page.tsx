'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

interface Heading {
  id: string;
  text: string;
}

/** "On this page": lists the h2[id] headings of the article and highlights the one in view. */
export function OnThisPage() {
  const pathname = usePathname();
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [active, setActive] = useState<string>('');

  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLHeadingElement>('main h2[id]'));
    // Defer so state is set from a callback, not synchronously in the effect body.
    const raf = requestAnimationFrame(() => {
      setHeadings(els.map((el) => ({ id: el.id, text: el.firstChild?.textContent ?? el.id })));
      setActive(els[0]?.id ?? '');
    });
    if (els.length === 0 || typeof IntersectionObserver === 'undefined') return () => cancelAnimationFrame(raf);
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-72px 0px -65% 0px' },
    );
    els.forEach((el) => io.observe(el));
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [pathname]);

  if (headings.length < 2) return null;
  return (
    <nav aria-label="On this page" className="text-sm">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">On this page</p>
      <ul className="space-y-1 border-l">
        {headings.map((h) => (
          <li key={h.id}>
            <a
              href={`#${h.id}`}
              aria-current={active === h.id ? 'location' : undefined}
              className={`-ml-px block border-l py-1 pl-3 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                active === h.id ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground'
              }`}
            >
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
