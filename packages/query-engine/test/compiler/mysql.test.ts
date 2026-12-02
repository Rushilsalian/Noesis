import { suite } from './harness';

suite({
  dialect: 'mysql',
  q: (n) => `\`${n}\``,
  ph: () => '?',
  grain: {
    day: 'DATE(`order_date`)',
    week: 'DATE_SUB(DATE(`order_date`), INTERVAL WEEKDAY(`order_date`) DAY)',
    month: 'DATE_ADD(MAKEDATE(YEAR(`order_date`), 1), INTERVAL (MONTH(`order_date`) - 1) MONTH)',
    quarter: 'DATE_ADD(MAKEDATE(YEAR(`order_date`), 1), INTERVAL (QUARTER(`order_date`) - 1) * 3 MONTH)',
    year: 'MAKEDATE(YEAR(`order_date`), 1)',
  },
  like: "lower(`region`) like lower(?) escape '\\\\'",
  limitPattern: () => /limit \?$/,
  limitIsParam: true,
});
