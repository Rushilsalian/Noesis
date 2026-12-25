select c.customer_id, d.week
from {{ ref('customers') }} as c
cross join {{ ref('shared_pkg', 'calendar') }} as d
