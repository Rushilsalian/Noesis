/** Core pricing copy for /pricing. Also an input to the assistant index (chunks `pricing-<slug>`). */

export interface CorePricing {
  readonly price: string;
  readonly detail: string;
}

export const pricingMetaDescription =
  'Lineage is free and open source, Embed has transparent INR plans paid via UPI, and GitQL is free during the beta.';

export const pricingHero = {
  eyebrow: 'Pricing',
  title: 'Small, honest INR plans. Paid via UPI.',
  lead: 'Lineage is free. Embed has transparent monthly INR tiers: scan the UPI QR in your workspace console, upload your 12-digit UTR proof, and receive confirmation by email. GitQL is free while it is in beta.',
} as const;

export const pricingByProductSection = {
  title: 'Pricing by product',
  lead: 'Our three core products, and what each one costs today.',
} as const;

/** How each core product is priced, in the order the products appear on the site. */
export const corePricing: Readonly<Record<string, CorePricing>> = {
  lineage: {
    price: 'Free, open source',
    detail: 'The CLI, local viewer and MCP server are Apache-2.0. Nothing to buy.',
  },
  embed: {
    price: 'From ₹0 / month',
    detail: 'A free development workspace, then Starter and Growth plans below.',
  },
  gitql: {
    price: 'Free during the beta',
    detail: 'We will publish pricing before the beta ends, and beta users hear first.',
  },
};

export const pricingPlansSection = {
  title: 'Embed workspace plans',
  lead: 'Paid in INR via UPI. The free plan also covers the hosted Lineage viewer.',
} as const;

export const pricingLabSection = {
  eyebrow: 'Noesis Lab · in R&D',
  title: 'Lab projects are not for sale.',
  lead: "We don't charge for research and development work. Follow a project to hear when it leaves the Lab.",
} as const;
