/*
 legacy_linked.sql - one object that needs a linked server, kept out of legacy.sql.
 SQL Server resolves four-part names when a module is created (error 7202 when the linked
 server is missing), so apply this only to a server that has a linked server named srv:
     EXEC sp_addlinkedserver @server = N'srv', @srvproduct = N'SQL Server';
 The offline snapshot scan always includes it; live tests do not.
*/
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

/* ---------------------------------------------------------------------------
   23. usp_rd_linked : four-part name with an empty database part (srv..dbo.t).
       Expected: the remote table becomes an external node [srv].[(default)].[dbo].[t].
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE legacy.usp_rd_linked
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  c.CustomerID, r.RefCd
    FROM    Sales.Customer AS c
            JOIN srv..dbo.t AS r ON r.CustID = c.CustomerID
    WHERE   c.TerritoryID = 1;
END;
GO
