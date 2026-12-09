export interface CaseStudyReference {
  label: string;
  platform: 'Medium' | 'X' | 'LinkedIn';
  url: string;
}

export interface CaseStudy {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  date: string;
  tags: string[];
  summary: string;
  challenge: {
    headline: string;
    paragraphs: string[];
  };
  whyItHappened: {
    intro: string;
    reasons: { title: string; description: string }[];
  };
  solution: {
    title: string;
    intro: string;
    capabilities: { title: string; description: string }[];
  };
  outcome: {
    paragraphs: string[];
    takeaway: string;
  };
  references: CaseStudyReference[];
  linkedinEmbed?: {
    src: string;
    title: string;
    height: number;
    width: number;
  };
}

export const CASE_STUDIES: CaseStudy[] = [
  {
    id: 'cs-001',
    slug: 'catching-missing-cross-database-dependencies',
    title: 'Catching Missing Cross-Database Dependencies Before They Break Production',
    subtitle: 'A deployment passed testing but still carried a hidden dependency that could break production.',
    date: '2026-12-09',
    tags: [
      'SQLServer',
      'DatabaseManagement',
      'DataLineage',
      'DevOps',
      'DatabaseDevelopment',
      'SoftwareEngineering',
      'ProductionReadiness',
    ],
    summary:
      'A stored procedure in a SQL Server environment referenced another database that existed in UAT but was missing in production, bypassing deployment checks and smoke tests until an edge case triggered it.',
    challenge: {
      headline: 'The challenge: A deployment passed testing but still carried a hidden dependency that could break production.',
      paragraphs: [
        'A stored procedure in a SQL Server environment referenced another database that existed in UAT but was missing in production.',
        "The reference wasn't part of the application's regular execution path, so deployment checks appeared clean. Everything looked fine until an edge-case scenario triggered the procedure and failed because the referenced database wasn't available.",
      ],
    },
    whyItHappened: {
      intro: 'Three things made the issue difficult to catch:',
      reasons: [
        {
          title: 'Hidden cross-database dependencies',
          description:
            "SQL Server references don't always fail at deployment time, even when the target database is missing.",
        },
        {
          title: 'Environment drift',
          description:
            'UAT and production had different database objects, synonyms, or linked references, creating an unnoticed dependency gap.',
        },
        {
          title: 'Dormant code paths',
          description: "Unused or rarely executed branches weren't covered by regular smoke tests.",
        },
      ],
    },
    solution: {
      title: 'The solution: SQL Server dependency lineage',
      intro:
        'Lineage provides visibility into how SQL Server tables and stored procedures interact by mapping which objects read, write, or call one another. With dependency lineage, development teams can:',
      capabilities: [
        {
          title: 'Verify connections across environments',
          description: 'Identify cross-database references that exist in UAT but are missing in production.',
        },
        {
          title: 'Surface unreferenced objects',
          description:
            'Distinguish genuinely unused objects from dormant or edge-case dependencies before deciding what to release.',
        },
        {
          title: 'Detect dependency anomalies early',
          description: 'Track dependency drift and flag unresolved references before they become production incidents.',
        },
      ],
    },
    outcome: {
      paragraphs: [
        'Instead of relying only on deployment success and smoke tests, teams gain a clearer picture of their SQL Server dependency landscape before release.',
        'Hidden references become visible. Environment mismatches can be investigated earlier. Developers can make more informed decisions about what is safe to deploy.',
      ],
      takeaway:
        "A successful deployment doesn't always mean a safe deployment. Understanding database dependencies before release can help prevent hidden cross-database references from becoming unexpected production failures.",
    },
    references: [
      {
        label: 'Read on Medium',
        platform: 'Medium',
        url: 'https://medium.com/@usenoesis/case-study-catching-missing-cross-database-dependencies-before-they-break-production-fa59d5d1b294?sharedUserId=usenoesis',
      },
      {
        label: 'View post on X',
        platform: 'X',
        url: 'https://x.com/UseNoesis/status/2130542046167621778?a=x2QNxBGkL_X6hQKOM2s&s=20',
      },
      {
        label: 'View post on LinkedIn',
        platform: 'LinkedIn',
        url: 'https://www.linkedin.com/feed/update/urn:li:share:7536309434638077952',
      },
    ],
    linkedinEmbed: {
      src: 'https://www.linkedin.com/embed/feed/update/urn:li:share:7536309434638077952?collapsed=1',
      title: 'Embedded post',
      height: 504,
      width: 504,
    },
  },
];
