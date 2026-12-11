{{ config(materialized='incremental') }}

{# amounts come from the payment source #}
select
    o.order_id,
    o.customer_id,
    sum(p.amount) as amount
from {{ ref('stg_orders') }} as o
left join {{ source('stripe', 'payment') }} as p on p.order_id = o.order_id
group by o.order_id, o.customer_id
