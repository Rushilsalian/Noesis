/*
===============================================================================
 legacy.sql - synthetic "legacy" objects for the Noesis Lineage parser tests
===============================================================================
 Target   : AdventureWorks2022 (SQL Server 2016 SP1+ for CREATE OR ALTER)
 Run with : sqlcmd -d AdventureWorks2022 -i legacy.sql
 Re-run   : safe. Schema is created if missing, tables are dropped and
            recreated, views/procs/functions use CREATE OR ALTER.
 Scope    : everything lives in schema [legacy]. The script only READS the
            real AdventureWorks tables; procs only WRITE to legacy.* tables
            (plus dbo.uspLogError in the CATCH of one proc, never executed
            by this script). Nothing is executed here, objects are only created.
 Truth    : legacy_expected.yaml lists, per object, the expected reads,
            writes, calls and parse status that parser tests assert against.

 Objects (22 views/procs/functions + 4 tables):
   Views       vw_cst_ttl, vw_cst_ttl_hi, vw_prod_cat_x, vw_ord_union_x
   Functions   fn_ord_net (scalar), fn_sp_ord_tvf (inline TVF)
   Procs       usp_RptCustRev_v2_FINAL, sp_x_ord_upd, usp_ld_stg_ord,
               usp_mrg_cust_agg, usp_del_stale_stg, usp_tmp_tbl_rpt,
               usp_tvar_emp, usp_sel_into_snap, usp_cust_agg_all,
               sp_x_nightly_batch, usp_cur_emp_vac, usp_dyn_rpt_by_tbl,
               usp_dyn_ord_srch, usp_sp_comm_calc, usp_enc_stub (WITH ENCRYPTION),
               usp_mrg_multi
   (usp_rd_linked lives in legacy_linked.sql: SQL Server needs the linked server to
   exist when a four-part name is compiled, so it is not applied to the live database.)
   Tables      stg_ord_x, tbl_cust_agg, tbl_prod_snap, tbl_audit_log
   (usp_sel_into_snap also creates legacy.tmp_ord_dump at run time.)

 Expected: 19 ok, 2 partial (the two dynamic SQL procs), 1 failed (the encrypted stub);
 20 ok with legacy_linked.sql. Gate: ok / parseable objects >= 90% (20/22); encrypted
 modules have no readable definition so they are excluded from the denominator.
===============================================================================
*/
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

IF SCHEMA_ID(N'legacy') IS NULL
    EXEC(N'CREATE SCHEMA legacy AUTHORIZATION dbo');
GO

/* ---------------------------------------------------------------------------
   Legacy tables
   --------------------------------------------------------------------------- */
DROP TABLE IF EXISTS legacy.tmp_ord_dump;
DROP TABLE IF EXISTS legacy.stg_ord_x;
DROP TABLE IF EXISTS legacy.tbl_cust_agg;
DROP TABLE IF EXISTS legacy.tbl_prod_snap;
DROP TABLE IF EXISTS legacy.tbl_audit_log;
GO

CREATE TABLE legacy.stg_ord_x (
    OrdID   int          NOT NULL,
    CustID  int          NOT NULL,
    OrdDt   datetime     NOT NULL,
    StatCd  tinyint      NOT NULL,
    Amt     money        NULL,
    LoadDt  datetime     NOT NULL CONSTRAINT DF_stg_ord_x_LoadDt DEFAULT (GETDATE()),
    CONSTRAINT PK_stg_ord_x PRIMARY KEY (OrdID)
);
GO

CREATE TABLE legacy.tbl_cust_agg (
    CustID     int          NOT NULL,
    OrdCnt     int          NOT NULL,
    TotAmt     money        NOT NULL,
    LastOrdDt  datetime     NULL,
    Tier       char(1)      NOT NULL CONSTRAINT DF_tbl_cust_agg_Tier DEFAULT ('C'),
    UpdDt      datetime     NOT NULL CONSTRAINT DF_tbl_cust_agg_UpdDt DEFAULT (GETDATE()),
    CONSTRAINT PK_tbl_cust_agg PRIMARY KEY (CustID)
);
GO

CREATE TABLE legacy.tbl_prod_snap (
    ProdID  int            NOT NULL,
    ProdNm  nvarchar(50)   NOT NULL,
    ListPr  money          NOT NULL,
    SnapDt  datetime       NOT NULL
);
GO

CREATE TABLE legacy.tbl_audit_log (
    LogID   int IDENTITY(1,1) NOT NULL,
    ProcNm  sysname           NOT NULL,
    Msg     nvarchar(400)     NULL,
    LogDt   datetime          NOT NULL CONSTRAINT DF_tbl_audit_log_LogDt DEFAULT (GETDATE()),
    CONSTRAINT PK_tbl_audit_log PRIMARY KEY (LogID)
);
GO

/* ---------------------------------------------------------------------------
   1. vw_cst_ttl : customer totals. 3-way join, GROUP BY, HAVING, magic status 5
   --------------------------------------------------------------------------- */
CREATE OR ALTER VIEW legacy.vw_cst_ttl
AS
SELECT  c.CustomerID                      AS cst_id,
        p.FirstName + ' ' + p.LastName    AS cst_nm,
        COUNT(*)                          AS ord_cnt,
        SUM(h.TotalDue)                   AS ttl
FROM    Sales.Customer AS c
        INNER JOIN Sales.SalesOrderHeader AS h ON h.CustomerID = c.CustomerID
        LEFT  JOIN Person.Person AS p ON p.BusinessEntityID = c.PersonID
WHERE   h.Status = 5
  AND   h.OrderDate >= '20130101'
GROUP BY c.CustomerID, p.FirstName, p.LastName
HAVING  SUM(h.TotalDue) > 1000;
GO

/* ---------------------------------------------------------------------------
   2. vw_cst_ttl_hi : view on a view, magic number threshold
   --------------------------------------------------------------------------- */
CREATE OR ALTER VIEW legacy.vw_cst_ttl_hi
AS
SELECT  v.cst_id, v.cst_nm, v.ttl,
        CASE WHEN v.ttl > 100000 THEN 'A'
             WHEN v.ttl > 50000  THEN 'B'
             ELSE 'C' END AS tier_cd
FROM    legacy.vw_cst_ttl AS v
WHERE   v.ttl > 25000;
GO

/* ---------------------------------------------------------------------------
   3. vw_prod_cat_x : product -> subcategory -> category, live products only
   --------------------------------------------------------------------------- */
CREATE OR ALTER VIEW legacy.vw_prod_cat_x
AS
SELECT  pr.ProductID,
        pr.Name           AS prod_nm,
        sc.Name           AS subcat_nm,
        pc.Name           AS cat_nm,
        pr.ListPrice,
        pr.StandardCost
FROM    Production.Product AS pr
        JOIN Production.ProductSubcategory AS sc ON sc.ProductSubcategoryID = pr.ProductSubcategoryID
        JOIN Production.ProductCategory    AS pc ON pc.ProductCategoryID    = sc.ProductCategoryID
WHERE   pr.ListPrice > 0
  AND   pr.SellEndDate IS NULL
  AND   pr.FinishedGoodsFlag = 1;
GO

/* ---------------------------------------------------------------------------
   4. vw_ord_union_x : UNION ALL across sales and purchasing, cross-schema
   --------------------------------------------------------------------------- */
CREATE OR ALTER VIEW legacy.vw_ord_union_x
AS
SELECT  'S' AS src, h.SalesOrderID AS ord_id, h.OrderDate, h.TotalDue
FROM    Sales.SalesOrderHeader AS h
WHERE   h.Status IN (3, 5)
UNION ALL
SELECT  'P', po.PurchaseOrderID, po.OrderDate, po.TotalDue
FROM    Purchasing.PurchaseOrderHeader AS po
WHERE   po.Status <> 1;
GO

/* ---------------------------------------------------------------------------
   5. fn_ord_net : scalar function
   --------------------------------------------------------------------------- */
CREATE OR ALTER FUNCTION legacy.fn_ord_net (@OrdID int)
RETURNS money
AS
BEGIN
    DECLARE @r money;

    SELECT @r = SUM(d.LineTotal)
    FROM   Sales.SalesOrderDetail AS d
    WHERE  d.SalesOrderID = @OrdID
      AND  d.UnitPriceDiscount < 0.5;

    RETURN ISNULL(@r, 0);
END;
GO

/* ---------------------------------------------------------------------------
   6. fn_sp_ord_tvf : inline table-valued function
   --------------------------------------------------------------------------- */
CREATE OR ALTER FUNCTION legacy.fn_sp_ord_tvf (@SpID int, @From datetime)
RETURNS TABLE
AS
RETURN
(
    SELECT  h.SalesOrderID, h.OrderDate, h.SubTotal, h.TerritoryID
    FROM    Sales.SalesOrderHeader AS h
    WHERE   h.SalesPersonID = @SpID
      AND   h.OrderDate >= @From
      AND   h.Status NOT IN (4, 6)
);
GO

/* ---------------------------------------------------------------------------
   7. usp_RptCustRev_v2_FINAL : CTEs, multi-join, GROUP BY / HAVING, read only
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.usp_RptCustRev_v2_FINAL
    @FromDt datetime = '20120101',
    @ToDt   datetime = '20141231'
AS
BEGIN
    SET NOCOUNT ON;

    ;WITH ord AS (
        SELECT  h.SalesOrderID, h.CustomerID, h.OrderDate
        FROM    Sales.SalesOrderHeader AS h
        WHERE   h.OrderDate BETWEEN @FromDt AND @ToDt
          AND   h.Status IN (5)
          AND   h.OnlineOrderFlag = 1
    ),
    lines AS (
        SELECT  d.SalesOrderID, d.ProductID,
                SUM(d.OrderQty * d.UnitPrice * (1 - d.UnitPriceDiscount)) AS rev
        FROM    Sales.SalesOrderDetail AS d
        GROUP BY d.SalesOrderID, d.ProductID
    )
    SELECT  c.CustomerID,
            p.LastName,
            pr.Name AS top_prod,
            SUM(l.rev) AS rev_ttl
    FROM    ord AS o
            JOIN lines AS l            ON l.SalesOrderID = o.SalesOrderID
            JOIN Sales.Customer AS c   ON c.CustomerID   = o.CustomerID
            JOIN Person.Person AS p    ON p.BusinessEntityID = c.PersonID
            JOIN Production.Product AS pr ON pr.ProductID = l.ProductID
    WHERE   p.PersonType = 'IN'
    GROUP BY c.CustomerID, p.LastName, pr.Name
    HAVING  SUM(l.rev) > 5000
    ORDER BY rev_ttl DESC;
END;
GO

/* ---------------------------------------------------------------------------
   8. sp_x_ord_upd : UPDATE ... FROM ... JOIN with business filters
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.sp_x_ord_upd
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE  s
    SET     s.StatCd = h.Status,
            s.Amt    = h.TotalDue,
            s.LoadDt = GETDATE()
    FROM    legacy.stg_ord_x AS s
            INNER JOIN Sales.SalesOrderHeader AS h ON h.SalesOrderID = s.OrdID
    WHERE   h.Status IN (1, 2, 3)
      AND   h.ModifiedDate > DATEADD(DAY, -30, GETDATE())
      AND   h.TotalDue <> ISNULL(s.Amt, -1);
END;
GO

/* ---------------------------------------------------------------------------
   9. usp_ld_stg_ord : DELETE + INSERT...SELECT, transaction, TRY/CATCH
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.usp_ld_stg_ord
    @SinceDt datetime = '20130101'
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        DELETE FROM legacy.stg_ord_x
        WHERE  OrdDt >= @SinceDt;

        INSERT INTO legacy.stg_ord_x (OrdID, CustID, OrdDt, StatCd, Amt)
        SELECT  h.SalesOrderID, h.CustomerID, h.OrderDate, h.Status, h.TotalDue
        FROM    Sales.SalesOrderHeader AS h
        WHERE   h.OrderDate >= @SinceDt
          AND   h.Status IN (1, 2, 3, 5)
          AND   h.OnlineOrderFlag = 0
          AND   h.TotalDue > 0;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;

        INSERT INTO legacy.tbl_audit_log (ProcNm, Msg)
        VALUES (N'usp_ld_stg_ord', LEFT(ERROR_MESSAGE(), 400));

        THROW;
    END CATCH;
END;
GO

/* ---------------------------------------------------------------------------
   10. usp_mrg_cust_agg : MERGE with aggregated source
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.usp_mrg_cust_agg
AS
BEGIN
    SET NOCOUNT ON;

    MERGE legacy.tbl_cust_agg AS tgt
    USING (
        SELECT  h.CustomerID,
                COUNT(*)         AS cnt,
                SUM(h.TotalDue)  AS amt,
                MAX(h.OrderDate) AS last_dt
        FROM    Sales.SalesOrderHeader AS h
        WHERE   h.Status = 5
          AND   h.OrderDate >= '20110101'
        GROUP BY h.CustomerID
    ) AS src
        ON tgt.CustID = src.CustomerID
    WHEN MATCHED AND (tgt.TotAmt <> src.amt OR tgt.OrdCnt <> src.cnt) THEN
        UPDATE SET tgt.OrdCnt    = src.cnt,
                   tgt.TotAmt    = src.amt,
                   tgt.LastOrdDt = src.last_dt,
                   tgt.Tier      = CASE WHEN src.amt > 100000 THEN 'A'
                                        WHEN src.amt > 10000  THEN 'B'
                                        ELSE 'C' END,
                   tgt.UpdDt     = GETDATE()
    WHEN NOT MATCHED BY TARGET THEN
        INSERT (CustID, OrdCnt, TotAmt, LastOrdDt)
        VALUES (src.CustomerID, src.cnt, src.amt, src.last_dt)
    WHEN NOT MATCHED BY SOURCE THEN
        DELETE;
END;
GO

/* ---------------------------------------------------------------------------
   11. usp_del_stale_stg : DELETE with JOIN, EXISTS subquery
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.usp_del_stale_stg
AS
BEGIN
    SET NOCOUNT ON;

    DELETE  s
    FROM    legacy.stg_ord_x AS s
            INNER JOIN Sales.SalesOrderHeader AS h ON h.SalesOrderID = s.OrdID
    WHERE   h.Status = 6
       OR   h.OrderDate < '20110601';

    DELETE  s
    FROM    legacy.stg_ord_x AS s
    WHERE   NOT EXISTS (SELECT 1 FROM Sales.Customer AS c WHERE c.CustomerID = s.CustID);
END;
GO

/* ---------------------------------------------------------------------------
   12. usp_tmp_tbl_rpt : #temp tables (not lineage nodes), read only
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.usp_tmp_tbl_rpt
AS
BEGIN
    SET NOCOUNT ON;

    CREATE TABLE #t_lines (
        ProductID int NOT NULL,
        QtyTtl    int NOT NULL,
        RevTtl    money NOT NULL
    );

    INSERT INTO #t_lines (ProductID, QtyTtl, RevTtl)
    SELECT  d.ProductID, SUM(d.OrderQty), SUM(d.LineTotal)
    FROM    Sales.SalesOrderDetail AS d
    WHERE   d.ModifiedDate >= '20130101'
      AND   d.OrderQty > 1
    GROUP BY d.ProductID;

    SELECT  pr.ProductNumber, pr.Name, t.QtyTtl, t.RevTtl,
            t.RevTtl - (t.QtyTtl * pr.StandardCost) AS margin
    FROM    #t_lines AS t
            JOIN Production.Product AS pr ON pr.ProductID = t.ProductID
    WHERE   pr.Color IS NOT NULL
    ORDER BY margin DESC;

    DROP TABLE #t_lines;
END;
GO

/* ---------------------------------------------------------------------------
   13. usp_tvar_emp : table variable, 4 real tables, current employees
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.usp_tvar_emp
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @emp TABLE (
        BizID    int,
        FullNm   nvarchar(101),
        JobTitle nvarchar(50),
        DeptNm   nvarchar(50)
    );

    INSERT INTO @emp (BizID, FullNm, JobTitle, DeptNm)
    SELECT  e.BusinessEntityID,
            p.FirstName + N' ' + p.LastName,
            e.JobTitle,
            d.Name
    FROM    HumanResources.Employee AS e
            JOIN Person.Person AS p ON p.BusinessEntityID = e.BusinessEntityID
            JOIN HumanResources.EmployeeDepartmentHistory AS edh
                 ON edh.BusinessEntityID = e.BusinessEntityID AND edh.EndDate IS NULL
            JOIN HumanResources.Department AS d ON d.DepartmentID = edh.DepartmentID
    WHERE   e.CurrentFlag = 1
      AND   e.HireDate < '20100101';

    SELECT  x.BizID, x.FullNm, x.JobTitle, x.DeptNm
    FROM    @emp AS x
    WHERE   x.DeptNm IN (N'Sales', N'Marketing')
    ORDER BY x.FullNm;
END;
GO

/* ---------------------------------------------------------------------------
   14. usp_sel_into_snap : SELECT INTO #temp and into a legacy table,
       then INSERT...SELECT from the temp table
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.usp_sel_into_snap
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  pr.ProductID, pr.Name, pr.ListPrice
    INTO    #p
    FROM    Production.Product AS pr
    WHERE   pr.ListPrice > 0
      AND   pr.DiscontinuedDate IS NULL;

    INSERT INTO legacy.tbl_prod_snap (ProdID, ProdNm, ListPr, SnapDt)
    SELECT  p.ProductID, p.Name, p.ListPrice, GETDATE()
    FROM    #p AS p;

    DROP TABLE IF EXISTS legacy.tmp_ord_dump;

    SELECT  h.SalesOrderID, h.CustomerID, h.TotalDue
    INTO    legacy.tmp_ord_dump
    FROM    Sales.SalesOrderHeader AS h
    WHERE   h.Status = 5;

    DROP TABLE #p;
END;
GO

/* ---------------------------------------------------------------------------
   15. usp_cust_agg_all : orchestrator, only EXEC (calls edges), transaction
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.usp_cust_agg_all
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        EXEC legacy.usp_ld_stg_ord;
        EXEC legacy.sp_x_ord_upd;
        EXEC legacy.usp_mrg_cust_agg;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

/* ---------------------------------------------------------------------------
   16. sp_x_nightly_batch : nested EXEC, cross-schema EXEC (dbo.uspLogError)
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.sp_x_nightly_batch
AS
BEGIN
    SET NOCOUNT ON;

    BEGIN TRY
        EXECUTE legacy.usp_cust_agg_all;
        EXECUTE legacy.usp_del_stale_stg;
        EXECUTE legacy.usp_sel_into_snap;
    END TRY
    BEGIN CATCH
        EXECUTE dbo.uspLogError;
    END CATCH;
END;
GO

/* ---------------------------------------------------------------------------
   17. usp_cur_emp_vac : cursor over Employee, writes audit rows
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.usp_cur_emp_vac
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @id int, @hrs smallint;

    DECLARE cur_emp CURSOR LOCAL FAST_FORWARD FOR
        SELECT  e.BusinessEntityID, e.VacationHours
        FROM    HumanResources.Employee AS e
        WHERE   e.VacationHours > 80
          AND   e.CurrentFlag = 1;

    OPEN cur_emp;
    FETCH NEXT FROM cur_emp INTO @id, @hrs;

    WHILE @@FETCH_STATUS = 0
    BEGIN
        INSERT INTO legacy.tbl_audit_log (ProcNm, Msg)
        VALUES (N'usp_cur_emp_vac',
                N'Employee ' + CAST(@id AS nvarchar(10)) + N' has ' + CAST(@hrs AS nvarchar(10)) + N' vacation hours');

        FETCH NEXT FROM cur_emp INTO @id, @hrs;
    END;

    CLOSE cur_emp;
    DEALLOCATE cur_emp;
END;
GO

/* ---------------------------------------------------------------------------
   18. usp_dyn_rpt_by_tbl : dynamic SQL via EXEC(@sql)  -> expected PARTIAL
       Static part reads Sales.SalesTerritory; the dynamic target is unknown.
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.usp_dyn_rpt_by_tbl
    @TblNm sysname,
    @TopN  int = 10
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @sql nvarchar(max);

    IF @TblNm NOT IN (N'Customer', N'SalesPerson', N'Store')
    BEGIN
        RAISERROR(N'Table not allowed', 16, 1);
        RETURN;
    END;

    SELECT  t.TerritoryID, t.Name
    FROM    Sales.SalesTerritory AS t
    WHERE   t.CountryRegionCode = 'US';

    SET @sql = N'SELECT TOP (' + CAST(@TopN AS nvarchar(10)) + N') * FROM Sales.' + QUOTENAME(@TblNm);
    EXEC (@sql);
END;
GO

/* ---------------------------------------------------------------------------
   19. usp_dyn_ord_srch : dynamic SQL via sp_executesql -> expected PARTIAL
       Static part reads Person.Person; the dynamic string reads
       Sales.SalesOrderHeader / Sales.Customer (best effort only).
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.usp_dyn_ord_srch
    @LastNm   nvarchar(50) = NULL,
    @MinTotal money        = 0,
    @Status   tinyint      = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @sql nvarchar(max);
    DECLARE @cnt int;

    SELECT @cnt = COUNT(*)
    FROM   Person.Person AS p
    WHERE  p.LastName = @LastNm;

    SET @sql = N'SELECT h.SalesOrderID, h.OrderDate, h.TotalDue
                 FROM   Sales.SalesOrderHeader AS h
                        JOIN Sales.Customer AS c ON c.CustomerID = h.CustomerID
                 WHERE  h.TotalDue >= @pTotal';

    IF @Status IS NOT NULL
        SET @sql = @sql + N' AND h.Status = @pStatus';

    EXEC sp_executesql @sql,
         N'@pTotal money, @pStatus tinyint',
         @pTotal = @MinTotal, @pStatus = @Status;
END;
GO

/* ---------------------------------------------------------------------------
   20. usp_sp_comm_calc : sales person commission; CROSS APPLY inline TVF and
       scalar function call (function refs are recorded as calls)
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.usp_sp_comm_calc
    @From datetime = '20130101'
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  sp.BusinessEntityID,
            p.LastName,
            st.Name AS terr_nm,
            SUM(o.SubTotal)                          AS sub_ttl,
            SUM(legacy.fn_ord_net(o.SalesOrderID))   AS net_ttl,
            SUM(o.SubTotal) * sp.CommissionPct       AS comm
    FROM    Sales.SalesPerson AS sp
            JOIN HumanResources.Employee AS e ON e.BusinessEntityID = sp.BusinessEntityID
            JOIN Person.Person AS p           ON p.BusinessEntityID = sp.BusinessEntityID
            LEFT JOIN Sales.SalesTerritory AS st ON st.TerritoryID  = sp.TerritoryID
            CROSS APPLY legacy.fn_sp_ord_tvf(sp.BusinessEntityID, @From) AS o
    WHERE   e.CurrentFlag = 1
      AND   sp.SalesQuota IS NOT NULL
    GROUP BY sp.BusinessEntityID, p.LastName, st.Name, sp.CommissionPct
    HAVING  SUM(o.SubTotal) > 250000;
END;
GO

/* ---------------------------------------------------------------------------
   21. usp_enc_stub : WITH ENCRYPTION, so sys.sql_modules.definition is NULL.
       Expected FAILED (+ encrypted); the dependency rows still give references edges.
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.usp_enc_stub
WITH ENCRYPTION
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  c.CustomerID, c.TerritoryID
    FROM    Sales.Customer AS c
            JOIN Sales.SalesTerritory AS t ON t.TerritoryID = c.TerritoryID
    WHERE   t.CountryRegionCode = 'US';
END;
GO

/* ---------------------------------------------------------------------------
   22. usp_mrg_multi : MERGE with two UPDATE SET clauses (WHEN MATCHED and WHEN NOT MATCHED BY SOURCE)
       (the statement must stay one statement until its terminating semicolon)
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.usp_mrg_multi
AS
BEGIN
    SET NOCOUNT ON;

    MERGE legacy.tbl_prod_snap AS tgt
    USING (
        SELECT  pr.ProductID, pr.Name, pr.ListPrice
        FROM    Production.Product AS pr
        WHERE   pr.SellEndDate IS NULL
    ) AS src
        ON tgt.ProdID = src.ProductID
    WHEN MATCHED AND tgt.ListPr <> src.ListPrice THEN
        UPDATE SET tgt.ListPr = src.ListPrice,
                   tgt.SnapDt = GETDATE()
    WHEN NOT MATCHED BY TARGET THEN
        INSERT (ProdID, ProdNm, ListPr, SnapDt)
        VALUES (src.ProductID, src.Name, src.ListPrice, GETDATE())
    WHEN NOT MATCHED BY SOURCE THEN
        UPDATE SET tgt.ListPr = 0,
                   tgt.SnapDt = GETDATE();
END;
GO
