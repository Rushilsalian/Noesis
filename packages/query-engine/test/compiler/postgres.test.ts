import { suite } from './harness';

suite({
  dialect: 'postgres',
  q: (n) => `"${n}"`,
  ph: (n) => `$${n}`,
  grain: {
    day: `date_trunc('day', "order_date"::timestamp)`,
    week: `date_trunc('week', "order_date"::timestamp)`,
    month: `date_trunc('month', "order_date"::timestamp)`,
    quarter: `date_trunc('quarter', "order_date"::timestamp)`,
    year: `date_trunc('year', "order_date"::timestamp)`,
  },
  like: `"region" ilike $2 escape '\\'`,
  limitPattern: () => /limit \$\d+$/,
  limitIsParam: true,
});
