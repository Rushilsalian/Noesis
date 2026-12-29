-- Fictional slice of FinLedgerCBS. scripts/capture-cli.mjs runs the real CLI on it.
CREATE TABLE core.Branches (BranchId int PRIMARY KEY, BranchName nvarchar(80));
GO
CREATE TABLE core.Accounts (AccountId bigint PRIMARY KEY, BranchId int, ProductCode varchar(10));
GO
CREATE TABLE core.Transactions (TxnId bigint PRIMARY KEY, AccountId bigint, Amount decimal(18,2), PostedAt datetime2);
GO
CREATE TABLE rpt.MonthEndBalances (BranchId int, ProductCode varchar(10), Balance decimal(18,2));
GO
CREATE PROCEDURE rpt.usp_MonthEnd
AS
BEGIN
  INSERT INTO rpt.MonthEndBalances (BranchId, ProductCode, Balance)
  SELECT b.BranchId, a.ProductCode, SUM(t.Amount)
  FROM core.Transactions t
  JOIN core.Accounts a ON a.AccountId = t.AccountId
  JOIN core.Branches b ON b.BranchId = a.BranchId
  GROUP BY b.BranchId, a.ProductCode;
END
GO
CREATE VIEW rpt.vw_BranchBalances
AS
SELECT b.BranchName, m.ProductCode, m.Balance
FROM rpt.MonthEndBalances m
JOIN core.Branches b ON b.BranchId = m.BranchId;
GO
