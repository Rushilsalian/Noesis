CREATE PROCEDURE rpt.usp_BuildDailyRevenue
AS
BEGIN
  INSERT INTO rpt.DailyRevenue (RevenueDate, StoreId, Region, Revenue)
  SELECT s.SaleDate, s.StoreId, st.Region, SUM(s.NetAmount)
  FROM dbo.Sales s
  JOIN dbo.Stores st ON st.StoreId = s.StoreId
  WHERE s.SaleDate = CAST(GETDATE() - 1 AS date)
  GROUP BY s.SaleDate, st.Region, s.StoreId;
END
GO
CREATE VIEW dbo.vw_ProductMargin
AS
SELECT p.Sku, SUM(s.NetAmount - p.CostPrice) AS Margin
FROM dbo.Sales s
JOIN dbo.Products p ON p.Sku = s.Sku
GROUP BY p.Sku;
GO
CREATE VIEW rpt.vw_RegionRevenue
AS
SELECT d.Region, d.RevenueDate, SUM(d.Revenue) AS Revenue
FROM rpt.DailyRevenue d
GROUP BY d.Region, d.RevenueDate;
GO
CREATE PROCEDURE rpt.usp_EmailDailyDigest
AS
BEGIN
  SELECT d.StoreId, d.Revenue
  FROM rpt.DailyRevenue d
  WHERE d.RevenueDate = CAST(GETDATE() - 1 AS date);
END
GO
