# dbt fixture

A hand-written, much smaller project in the shape of the dbt-labs jaffle_shop sample
(https://github.com/dbt-labs/jaffle_shop, Apache-2.0, Copyright dbt Labs): the same
`raw_customers`/`raw_orders` seeds, `stg_*` views and `customers`/`orders` marts, trimmed to a few
lines each. `manifest.json` is written by hand to match (adapter `postgres`), not produced by dbt.
`legacy_report` has no compiled SQL and a `ref()` to a package model that is not in the project,
to cover the partial and inferred cases. No data from the sample is included.
