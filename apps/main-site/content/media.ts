import { CASE_STUDIES } from './case-studies';

export type SocialPlatform = 'medium' | 'linkedin' | 'x' | 'instagram' | 'producthunt';

export interface SocialProfile {
  readonly platform: SocialPlatform;
  readonly name: string;
  readonly handle: string;
  readonly href: string;
  readonly body: string;
}

/** Official Noesis profiles. Also published as Organization `sameAs`, so list only accounts Noesis owns. */
export const SOCIAL_PROFILES: Readonly<Record<SocialPlatform, SocialProfile>> = {
  medium: {
    platform: 'medium',
    name: 'Medium',
    handle: '@usenoesis',
    href: 'https://medium.com/@usenoesis',
    body: 'Long-form writing on SQL Server dependencies, lineage and safer releases.',
  },
  linkedin: {
    platform: 'linkedin',
    name: 'LinkedIn',
    handle: 'in/usenoesis',
    href: 'https://www.linkedin.com/in/usenoesis/',
    body: 'Case studies and studio updates for teams that own a database.',
  },
  x: {
    platform: 'x',
    name: 'X',
    handle: '@UseNoesis',
    href: 'https://x.com/UseNoesis',
    body: 'Short notes and links.',
  },
  instagram: {
    platform: 'instagram',
    name: 'Instagram',
    handle: '@noesis.18',
    href: 'https://www.instagram.com/noesis.18/',
    body: 'Noesis in pictures.',
  },
  producthunt: {
    platform: 'producthunt',
    name: 'Product Hunt',
    handle: '@usenoesis',
    href: 'https://www.producthunt.com/@usenoesis',
    body: 'Find us in the Product Hunt community.',
  },
};

export interface FeaturedArticle {
  readonly title: string;
  readonly href: string;
}

/** Newest case study that has a Medium version; null when none has one. */
export function getFeaturedArticle(): FeaturedArticle | null {
  const newestFirst = [...CASE_STUDIES].sort((a, b) => b.date.localeCompare(a.date));
  for (const study of newestFirst) {
    const medium = study.references.find((r) => r.platform === 'Medium');
    if (medium) return { title: study.title, href: medium.url };
  }
  return null;
}
