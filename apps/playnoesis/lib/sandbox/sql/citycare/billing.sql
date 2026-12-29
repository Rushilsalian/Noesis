-- Fictional slice of CityCareHIS. scripts/capture-cli.mjs runs the real CLI on it.
CREATE TABLE dbo.Bills (BillId int PRIMARY KEY, PatientId int, Counter varchar(10), PaidAmount decimal(12,2), PaidAt datetime2);
GO
CREATE TABLE dbo.BillLines (BillId int, Code varchar(20), Amount decimal(12,2));
GO
CREATE TABLE dbo.Patients (PatientId int PRIMARY KEY, InsurerId int);
GO
CREATE TABLE dbo.Insurers (InsurerId int PRIMARY KEY, InsurerName nvarchar(80));
GO
CREATE TABLE dbo.InsuranceClaims (ClaimId int IDENTITY PRIMARY KEY, BillId int, InsurerId int, ClaimAmount decimal(12,2), Status varchar(20), SubmittedAt date);
GO
CREATE PROCEDURE claims.usp_SubmitClaims
AS
BEGIN
  INSERT INTO dbo.InsuranceClaims (BillId, InsurerId, ClaimAmount)
  SELECT b.BillId, i.InsurerId, SUM(bl.Amount)
  FROM dbo.Bills b
  JOIN dbo.BillLines bl ON bl.BillId = b.BillId
  JOIN dbo.Patients p ON p.PatientId = b.PatientId
  JOIN dbo.Insurers i ON i.InsurerId = p.InsurerId
  GROUP BY b.BillId, i.InsurerId;
END
GO
CREATE VIEW rpt.vw_DailyCollections
AS
SELECT b.Counter, CAST(b.PaidAt AS date) AS PaidOn, SUM(b.PaidAmount) AS Collected
FROM dbo.Bills b
GROUP BY b.Counter, CAST(b.PaidAt AS date);
GO
CREATE VIEW rpt.vw_ClaimAging
AS
SELECT i.InsurerName, c.BillId, c.ClaimAmount, DATEDIFF(day, c.SubmittedAt, GETDATE()) AS AgeDays
FROM dbo.InsuranceClaims c
JOIN dbo.Insurers i ON i.InsurerId = c.InsurerId
WHERE c.Status <> 'SETTLED';
GO
