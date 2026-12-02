import { suite } from './harness';

suite({
  dialect: 'mssql',
  q: (n) => `"${n}"`,
  ph: (n) => `@${n}`,
  grain: {
    day: 'CAST("order_date" AS date)',
    week: 'DATEADD(day, -((DATEPART(weekday, "order_date") + @@DATEFIRST - 2) % 7), CAST("order_date" AS date))',
    month: 'DATEFROMPARTS(YEAR("order_date"), MONTH("order_date"), 1)',
    quarter: 'DATEFROMPARTS(YEAR("order_date"), (DATEPART(quarter, "order_date") - 1) * 3 + 1, 1)',
    year: 'DATEFROMPARTS(YEAR("order_date"), 1, 1)',
  },
  like: `lower("region") like lower(@3) escape '\\'`,
  limitPattern: (n) => new RegExp(`^select (distinct )?top\\(${n}\\)`),
  limitIsParam: false,
});
