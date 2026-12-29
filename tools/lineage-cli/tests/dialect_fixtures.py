"""Hand-made catalog snapshots for MySQL, Oracle and Snowflake (no live instances exist).

Run ``uv run python tests/regen_dialects.py`` to rewrite ``fixtures/<dialect>/catalog.json`` and
the golden ``lineage.json`` next to it. Module texts are in the exact form the catalog readers
produce (``routine_definition`` and friends), so the parser sees what a live scan would give it.
"""

from __future__ import annotations

from typing import Any

from noesis_lineage.catalog import mysql, oracle, snowflake
from noesis_lineage.catalog.source import (
    CatalogData,
    ColumnRow,
    DependencyRow,
    ForeignKeyRow,
    ModuleRow,
    ObjectRow,
    PrimaryKeyRow,
    SynonymRow,
)

TABLES = {
    "customers": "id int NN, name varchar(100) NN, email varchar(200), tier varchar(10), created_at datetime",
    "orders": "id int NN, customer_id int NN, status varchar(20), total decimal(12,2), created_at datetime",
    "order_items": "id int NN, order_id int NN, product_id int NN, qty int, price decimal(12,2)",
    "products": "id int NN, sku varchar(40), name varchar(100), price decimal(12,2), category_id int",
    "categories": "id int NN, name varchar(60)",
    "audit_log": "id int NN, action varchar(60), created_at datetime",
    "daily_sales": "day date NN, orders int, total decimal(14,2)",
    "archived_orders": "id int NN, customer_id int, total decimal(12,2), archived_at datetime",
}
FKS = [
    ("fk_orders_customer", "orders", "customers", ("customer_id",)),
    ("fk_items_order", "order_items", "orders", ("order_id",)),
    ("fk_items_product", "order_items", "products", ("product_id",)),
]


def _columns(schema: str, case: str = "lower") -> list[ColumnRow]:
    out: list[ColumnRow] = []
    for table, spec in TABLES.items():
        for col in spec.split(", "):
            parts = col.split(" ")
            nullable = parts[-1] != "NN"
            dtype = " ".join(parts[1:-1] if not nullable else parts[1:])
            name = parts[0]
            tname = table
            if case == "upper":
                name, tname = name.upper(), table.upper()
            out.append(ColumnRow(schema, tname, name, dtype, nullable))
    return out


def _fks(schema: str, case: str = "lower") -> list[ForeignKeyRow]:
    f = str.upper if case == "upper" else str.lower
    return [
        ForeignKeyRow(f(n), schema, f(c), schema, f(p), tuple(f(x) for x in cols), (f("id"),))
        for n, c, p, cols in FKS
    ]


def _pks(schema: str, case: str = "lower") -> list[PrimaryKeyRow]:
    f = str.upper if case == "upper" else str.lower
    return [
        PrimaryKeyRow(schema, f(t), (f("id"),))
        for t, spec in TABLES.items()
        if spec.startswith("id int NN")
    ]


# ---------------------------------------------------------------------------- MySQL
def mysql_catalog() -> CatalogData:
    s = "shop"
    q = mysql._quote
    data = CatalogData(server_version="8.0.36", database_name=s, dialect="mysql")
    data.default_schema = s
    objs = [(t, "U") for t in TABLES]
    views = {
        "v_customer_orders": "select `c`.`id` AS `customer_id`,`c`.`name` AS `name`,count(`o`.`id`) AS `orders` from `shop`.`customers` `c` left join `shop`.`orders` `o` on((`o`.`customer_id` = `c`.`id`)) group by `c`.`id`,`c`.`name`",
        "v_order_totals": "select `o`.`id` AS `order_id`,sum((`i`.`qty` * `i`.`price`)) AS `total` from `shop`.`orders` `o` join `shop`.`order_items` `i` on((`i`.`order_id` = `o`.`id`)) group by `o`.`id`",
        "v_active_customers": "select `c`.`id` AS `id`,`c`.`name` AS `name` from `shop`.`customers` `c` where `c`.`id` in (select `shop`.`orders`.`customer_id` from `shop`.`orders` where (`shop`.`orders`.`status` = 'open'))",
        "v_product_sales": "select `p`.`sku` AS `sku`,`p`.`name` AS `name`,sum(`i`.`qty`) AS `units` from `shop`.`products` `p` join `shop`.`order_items` `i` on((`i`.`product_id` = `p`.`id`)) group by `p`.`sku`,`p`.`name`",
        "v_vip_orders": "select `o`.`id` AS `id`,`o`.`total` AS `total` from `shop`.`orders` `o` join `shop`.`customers` `c` on((`c`.`id` = `o`.`customer_id`)) where (`c`.`tier` = 'vip')",
        "v_category_sales": "select `k`.`name` AS `category`,sum((`i`.`qty` * `i`.`price`)) AS `revenue` from `shop`.`categories` `k` join `shop`.`products` `p` on((`p`.`category_id` = `k`.`id`)) join `shop`.`order_items` `i` on((`i`.`product_id` = `p`.`id`)) group by `k`.`name`",
    }
    routines: dict[str, tuple[str, str | None, str | None]] = {
        "sp_refresh_daily_sales": (
            "PROCEDURE",
            None,
            """BEGIN
  DELETE FROM shop.daily_sales WHERE day = CURDATE();
  INSERT INTO shop.daily_sales (day, orders, total)
  SELECT CURDATE(), COUNT(*), SUM(total) FROM shop.orders WHERE DATE(created_at) = CURDATE();
END""",
        ),
        "sp_archive_old_orders": (
            "PROCEDURE",
            None,
            """BEGIN
  DECLARE cutoff DATETIME;
  SET cutoff = DATE_SUB(NOW(), INTERVAL 1 YEAR);
  INSERT INTO shop.archived_orders (id, customer_id, total, archived_at)
  SELECT id, customer_id, total, NOW() FROM shop.orders WHERE created_at < cutoff;
  DELETE FROM shop.orders WHERE created_at < cutoff;
  CALL shop.sp_log_action('archive');
END""",
        ),
        "sp_log_action": (
            "PROCEDURE",
            None,
            """BEGIN
  INSERT INTO shop.audit_log (action, created_at) VALUES (p_action, NOW());
END""",
        ),
        "sp_close_order": (
            "PROCEDURE",
            None,
            """BEGIN
  IF EXISTS (SELECT 1 FROM shop.orders WHERE id = p_id AND status = 'open') THEN
    UPDATE shop.orders SET status = 'closed' WHERE id = p_id;
    CALL shop.sp_log_action('close');
  ELSE
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'not open';
  END IF;
END""",
        ),
        "sp_restock": (
            "PROCEDURE",
            None,
            """BEGIN
  DECLARE done INT DEFAULT 0;
  DECLARE cur CURSOR FOR SELECT id FROM shop.products WHERE price > 0;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = 1;
  OPEN cur;
  read_loop: LOOP
    FETCH cur INTO v_id;
    IF done = 1 THEN LEAVE read_loop; END IF;
    INSERT INTO shop.audit_log (action, created_at) VALUES (CONCAT('restock ', v_id), NOW());
  END LOOP;
  CLOSE cur;
END""",
        ),
        "sp_nightly": (
            "PROCEDURE",
            None,
            """BEGIN
  CALL shop.sp_refresh_daily_sales();
  CALL shop.sp_archive_old_orders();
  WHILE (SELECT COUNT(*) FROM shop.orders WHERE status = 'stuck') > 0 DO
    UPDATE shop.orders SET status = 'open' WHERE status = 'stuck' LIMIT 100;
  END WHILE;
END""",
        ),
        "sp_dynamic_report": (
            "PROCEDURE",
            None,
            """BEGIN
  SET @sql = CONCAT('SELECT * FROM shop.', p_table);
  PREPARE stmt FROM @sql;
  EXECUTE stmt;
  DEALLOCATE PREPARE stmt;
END""",
        ),
        "sp_encrypted_admin": ("PROCEDURE", None, None),
        "fn_order_total": (
            "FUNCTION",
            "decimal(14,2)",
            "RETURN (SELECT COALESCE(SUM(qty * price), 0) FROM shop.order_items WHERE order_id = p_id)",
        ),
        "fn_tier_discount": (
            "FUNCTION",
            "decimal(5,2)",
            """BEGIN
  DECLARE d DECIMAL(5,2);
  SELECT CASE tier WHEN 'vip' THEN 0.2 ELSE 0 END INTO d FROM shop.customers WHERE id = p_customer;
  RETURN d;
END""",
        ),
        "fn_is_active": (
            "FUNCTION",
            "tinyint(1)",
            "RETURN EXISTS (SELECT 1 FROM shop.orders WHERE customer_id = p_customer AND status = 'open')",
        ),
    }
    for v in views:
        objs.append((v, "V"))
    for r, (kind, _, _) in routines.items():
        objs.append((r, "P" if kind == "PROCEDURE" else "FN"))
    data.objects = [ObjectRow(s, n, t) for n, t in objs]
    data.columns = _columns(s)
    data.foreign_keys = _fks(s)
    data.primary_keys = _pks(s)
    for v, body in views.items():
        data.modules.append(ModuleRow(s, v, f"CREATE VIEW {q(s)}.{q(v)} AS {body}"))
    params = {
        "sp_log_action": [("IN", "p_action", "varchar(50)")],
        "sp_close_order": [("IN", "p_id", "int")],
        "sp_dynamic_report": [("IN", "p_table", "varchar(64)")],
        "fn_order_total": [("IN", "p_id", "int")],
        "fn_tier_discount": [("IN", "p_customer", "int")],
        "fn_is_active": [("IN", "p_customer", "int")],
    }
    for r, (kind, ret, body) in routines.items():
        data.modules.append(
            ModuleRow(
                s,
                r,
                mysql.routine_definition(s, r, kind, ret, body, params.get(r, ()))
                if body
                else None,
            )
        )
    return data


# ---------------------------------------------------------------------------- Oracle
ORACLE_SOURCE: dict[tuple[str, str], str] = {
    ("PROCEDURE", "REFRESH_DAILY_SALES"): """PROCEDURE refresh_daily_sales IS
BEGIN
  DELETE FROM daily_sales WHERE day = TRUNC(SYSDATE);
  INSERT INTO daily_sales (day, orders, total)
  SELECT TRUNC(SYSDATE), COUNT(*), SUM(total) FROM orders WHERE TRUNC(created_at) = TRUNC(SYSDATE);
  COMMIT;
END refresh_daily_sales;
""",
    ("PROCEDURE", "ARCHIVE_OLD_ORDERS"): """PROCEDURE archive_old_orders (p_days IN NUMBER) AS
  v_cutoff DATE := SYSDATE - p_days;
  v_count  NUMBER;
  CURSOR c_old IS SELECT id, customer_id, total FROM orders WHERE created_at < v_cutoff;
BEGIN
  FOR r IN c_old LOOP
    INSERT INTO archived_orders (id, customer_id, total, archived_at)
    VALUES (r.id, r.customer_id, r.total, SYSDATE);
  END LOOP;
  DELETE FROM orders WHERE created_at < v_cutoff;
  v_count := SQL%ROWCOUNT;
  DBMS_OUTPUT.PUT_LINE('archived ' || v_count);
  order_pkg.log_action('archive');
EXCEPTION
  WHEN OTHERS THEN
    ROLLBACK;
    RAISE;
END archive_old_orders;
""",
    ("PROCEDURE", "CLOSE_ORDER"): """PROCEDURE close_order (p_id IN NUMBER) IS
  v_status VARCHAR2(20);
BEGIN
  SELECT status INTO v_status FROM orders WHERE id = p_id;
  IF v_status = 'open' THEN
    UPDATE orders SET status = 'closed' WHERE id = p_id;
    order_pkg.log_action('close');
  ELSIF v_status IS NULL THEN
    RAISE_APPLICATION_ERROR(-20001, 'missing');
  END IF;
END close_order;
""",
    ("PROCEDURE", "DYNAMIC_PURGE"): """PROCEDURE dynamic_purge (p_table IN VARCHAR2) IS
BEGIN
  EXECUTE IMMEDIATE 'DELETE FROM ' || p_table || ' WHERE created_at < SYSDATE - 365';
  EXECUTE IMMEDIATE 'TRUNCATE TABLE audit_log';
END dynamic_purge;
""",
    ("PROCEDURE", "NIGHTLY_BATCH"): """PROCEDURE nightly_batch IS
BEGIN
  refresh_daily_sales;
  archive_old_orders(30);
  FOR r IN (SELECT id FROM customers WHERE tier = 'vip') LOOP
    UPDATE customers SET tier = 'vip' WHERE id = r.id;
  END LOOP;
END nightly_batch;
""",
    ("FUNCTION", "ORDER_TOTAL"): """FUNCTION order_total (p_id IN NUMBER) RETURN NUMBER IS
  v_total NUMBER;
BEGIN
  SELECT NVL(SUM(qty * price), 0) INTO v_total FROM order_items WHERE order_id = p_id;
  RETURN v_total;
END order_total;
""",
    ("FUNCTION", "TIER_DISCOUNT"): """FUNCTION tier_discount (p_customer IN NUMBER) RETURN NUMBER IS
  v_tier customers.tier%TYPE;
BEGIN
  SELECT tier INTO v_tier FROM customers WHERE id = p_customer;
  RETURN CASE v_tier WHEN 'vip' THEN 0.2 ELSE 0 END;
END tier_discount;
""",
    ("PACKAGE BODY", "ORDER_PKG"): """PACKAGE BODY order_pkg AS
  g_calls NUMBER := 0;

  PROCEDURE log_action (p_action IN VARCHAR2);

  PROCEDURE log_action (p_action IN VARCHAR2) IS
  BEGIN
    INSERT INTO audit_log (action, created_at) VALUES (p_action, SYSDATE);
    g_calls := g_calls + 1;
  END log_action;

  PROCEDURE place_order (p_customer IN NUMBER, p_total IN NUMBER) IS
    v_id NUMBER;
  BEGIN
    INSERT INTO orders (customer_id, status, total, created_at)
    VALUES (p_customer, 'open', p_total, SYSDATE)
    RETURNING id INTO v_id;
    log_action('place ' || v_id);
  END place_order;

  FUNCTION open_orders (p_customer IN NUMBER) RETURN NUMBER IS
    v_n NUMBER;
  BEGIN
    SELECT COUNT(*) INTO v_n FROM orders WHERE customer_id = p_customer AND status = 'open';
    RETURN v_n;
  END open_orders;

  PROCEDURE cancel_order (p_id IN NUMBER) IS
    PROCEDURE note (p_msg IN VARCHAR2) IS
    BEGIN
      log_action(p_msg);
    END note;
  BEGIN
    UPDATE orders SET status = 'cancelled' WHERE id = p_id;
    note('cancel');
  END cancel_order;
END order_pkg;
""",
}


def oracle_catalog() -> CatalogData:
    s = "SALES"
    data = CatalogData(server_version="19.0.0.0.0", database_name="ORCLPDB1", dialect="oracle")
    data.default_schema = s
    data.objects = [ObjectRow(s, t.upper(), "U") for t in TABLES]
    views = {
        "V_CUSTOMER_ORDERS": "SELECT c.id AS customer_id, c.name, COUNT(o.id) AS orders FROM customers c LEFT JOIN orders o ON o.customer_id = c.id GROUP BY c.id, c.name",
        "V_ORDER_TOTALS": "SELECT o.id AS order_id, SUM(i.qty * i.price) AS total FROM orders o JOIN order_items i ON i.order_id = o.id GROUP BY o.id",
        "V_ACTIVE_CUSTOMERS": "SELECT c.id, c.name FROM customers c WHERE c.id IN (SELECT customer_id FROM orders WHERE status = 'open')",
        "V_PRODUCT_SALES": "SELECT p.sku, p.name, SUM(i.qty) AS units FROM products p JOIN order_items i ON i.product_id = p.id GROUP BY p.sku, p.name",
        "V_VIP_ORDERS": "SELECT o.id, o.total FROM orders o JOIN customers c ON c.id = o.customer_id WHERE c.tier = 'vip' WITH READ ONLY",
        "V_CATEGORY_SALES": "SELECT k.name AS category, SUM(i.qty * i.price) AS revenue FROM categories k JOIN products p ON p.category_id = k.id JOIN order_items i ON i.product_id = p.id GROUP BY k.name",
    }
    for v in views:
        data.objects.append(ObjectRow(s, v, "V"))
    for (kind, name), _ in ORACLE_SOURCE.items():
        if kind == "PROCEDURE":
            data.objects.append(ObjectRow(s, name, "P"))
        elif kind == "FUNCTION":
            data.objects.append(ObjectRow(s, name, "FN"))
    data.columns = _columns(s, "upper")
    data.foreign_keys = _fks(s, "upper")
    data.primary_keys = _pks(s, "upper")
    data.synonyms = [SynonymRow(s, "ORDERS_SYN", "[SALES].[ORDERS]")]
    for v, body in views.items():
        data.modules.append(
            ModuleRow(s, v, f"CREATE VIEW {oracle._quote(s)}.{oracle._quote(v)} AS {body}")
        )
    rows: list[tuple[Any, ...]] = []
    for (kind, name), text in ORACLE_SOURCE.items():
        for n, line in enumerate(text.splitlines(keepends=True), start=1):
            rows.append((s, name, kind, n, line))
    oracle.OracleCatalogSource._read_source(data, rows)
    data.dependencies = [
        DependencyRow(s, "REFRESH_DAILY_SALES", None, None, s, "ORDERS"),
        DependencyRow(s, "NIGHTLY_BATCH", None, None, s, "REFRESH_DAILY_SALES"),
        DependencyRow(s, "V_VIP_ORDERS", None, None, s, "ORDERS"),
    ]
    return data


# ---------------------------------------------------------------------------- Snowflake
def snowflake_catalog() -> CatalogData:
    s = "SALES"
    q = snowflake._quote
    data = CatalogData(server_version="8.40.1", database_name="ANALYTICS", dialect="snowflake")
    data.objects = [ObjectRow(s, t.upper(), "U") for t in TABLES]
    views = {
        "V_CUSTOMER_ORDERS": "SELECT c.id AS customer_id, c.name, COUNT(o.id) AS orders FROM sales.customers c LEFT JOIN sales.orders o ON o.customer_id = c.id GROUP BY c.id, c.name",
        "V_ORDER_TOTALS": "SELECT o.id AS order_id, SUM(i.qty * i.price) AS total FROM sales.orders o JOIN sales.order_items i ON i.order_id = o.id GROUP BY o.id",
        "V_ACTIVE_CUSTOMERS": "SELECT c.id, c.name FROM sales.customers c WHERE c.id IN (SELECT customer_id FROM sales.orders WHERE status = 'open')",
        "V_PRODUCT_SALES": "SELECT p.sku, p.name, SUM(i.qty) AS units FROM sales.products p JOIN sales.order_items i ON i.product_id = p.id GROUP BY p.sku, p.name",
        "V_VIP_ORDERS": "WITH vip AS (SELECT id FROM sales.customers WHERE tier = 'vip') SELECT o.id, o.total FROM sales.orders o JOIN vip ON vip.id = o.customer_id",
    }
    for v, body in views.items():
        data.objects.append(ObjectRow(s, v, "V"))
        data.modules.append(ModuleRow(s, v, f"create or replace view {q(s)}.{q(v)} as {body}"))
    sql_procs = {
        "SP_REFRESH_DAILY_SALES": (
            "()",
            "VARCHAR",
            """BEGIN
  DELETE FROM sales.daily_sales WHERE day = CURRENT_DATE();
  INSERT INTO sales.daily_sales (day, orders, total)
    SELECT CURRENT_DATE(), COUNT(*), SUM(total) FROM sales.orders WHERE created_at::DATE = CURRENT_DATE();
  RETURN 'ok';
END;""",
        ),
        "SP_ARCHIVE_OLD_ORDERS": (
            "(DAYS NUMBER)",
            "NUMBER",
            """DECLARE
  cutoff TIMESTAMP := DATEADD(day, -:days, CURRENT_TIMESTAMP());
  moved NUMBER DEFAULT 0;
BEGIN
  INSERT INTO sales.archived_orders (id, customer_id, total, archived_at)
    SELECT id, customer_id, total, CURRENT_TIMESTAMP() FROM sales.orders WHERE created_at < :cutoff;
  DELETE FROM sales.orders WHERE created_at < :cutoff;
  CALL sales.sp_log_action('archive');
  RETURN moved;
END;""",
        ),
        "SP_LOG_ACTION": (
            "(ACTION VARCHAR)",
            "VARCHAR",
            """BEGIN
  INSERT INTO sales.audit_log (action, created_at) VALUES (:action, CURRENT_TIMESTAMP());
  RETURN 'logged';
END;""",
        ),
        "SP_CLOSE_ORDER": (
            "(ID NUMBER)",
            "VARCHAR",
            """BEGIN
  IF (EXISTS (SELECT 1 FROM sales.orders WHERE id = :id AND status = 'open')) THEN
    UPDATE sales.orders SET status = 'closed' WHERE id = :id;
    CALL sales.sp_log_action('close');
  ELSE
    RETURN 'not open';
  END IF;
  RETURN 'closed';
END;""",
        ),
        "SP_VIP_REPORT": (
            "()",
            "TABLE (ID NUMBER, TOTAL NUMBER)",
            """DECLARE
  res RESULTSET DEFAULT (SELECT o.id, o.total FROM sales.orders o JOIN sales.customers c ON c.id = o.customer_id WHERE c.tier = 'vip');
BEGIN
  RETURN TABLE(res);
END;""",
        ),
        "SP_LOOP_CUSTOMERS": (
            "()",
            "VARCHAR",
            """DECLARE
  c1 CURSOR FOR SELECT id FROM sales.customers WHERE tier = 'vip';
BEGIN
  FOR rec IN c1 DO
    INSERT INTO sales.audit_log (action, created_at) VALUES ('vip ' || rec.id, CURRENT_TIMESTAMP());
  END FOR;
  RETURN 'done';
END;""",
        ),
        "SP_DYNAMIC_PURGE": (
            "(TBL VARCHAR)",
            "VARCHAR",
            """BEGIN
  EXECUTE IMMEDIATE 'DELETE FROM ' || :tbl || ' WHERE created_at < DATEADD(day, -365, CURRENT_TIMESTAMP())';
  RETURN 'purged';
END;""",
        ),
        "SP_NIGHTLY": (
            "()",
            "VARCHAR",
            """BEGIN
  CALL sales.sp_refresh_daily_sales();
  CALL sales.sp_archive_old_orders(30);
  EXECUTE IMMEDIATE 'TRUNCATE TABLE sales.audit_log';
  RETURN 'ok';
END;""",
        ),
        "SP_JS_CLEANUP": (
            "()",
            "VARCHAR",
            "var rs = snowflake.execute({sqlText: 'DELETE FROM sales.audit_log'}); return 'ok';",
        ),
    }
    for name, (sig, ret, body) in sql_procs.items():
        data.objects.append(ObjectRow(s, name, "P"))
        lang = "JAVASCRIPT" if name == "SP_JS_CLEANUP" else "SQL"
        data.modules.append(
            ModuleRow(
                s, name, snowflake.routine_definition("PROCEDURE", s, name, sig, ret, lang, body)
            )
        )
    funcs = {
        "FN_ORDER_TOTAL": (
            "(ID NUMBER)",
            "NUMBER",
            "SQL",
            "(SELECT COALESCE(SUM(qty * price), 0) FROM sales.order_items WHERE order_id = id)",
        ),
        "FN_TIER_DISCOUNT": (
            "(TIER VARCHAR)",
            "NUMBER",
            "SQL",
            "CASE WHEN tier = 'vip' THEN 0.2 ELSE 0 END",
        ),
        "FN_VIP_IDS": (
            "()",
            "TABLE (ID NUMBER)",
            "SQL",
            "SELECT id FROM sales.customers WHERE tier = 'vip'",
        ),
    }
    for name, (sig, ret, lang, body) in funcs.items():
        data.objects.append(ObjectRow(s, name, "FN"))
        data.modules.append(
            ModuleRow(
                s, name, snowflake.routine_definition("FUNCTION", s, name, sig, ret, lang, body)
            )
        )
    data.columns = _columns(s, "upper")
    data.foreign_keys = _fks(s, "upper")
    data.primary_keys = _pks(s, "upper")
    return data
