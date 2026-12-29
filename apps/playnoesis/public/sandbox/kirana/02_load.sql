CREATE FUNCTION dbo.fn_GstRate (@Sku varchar(20)) RETURNS decimal(5,2)
AS
BEGIN
  DECLARE @Rate decimal(5,2);
  SELECT @Rate = CASE WHEN p.HsnCode LIKE '10%' THEN 0 ELSE 5 END FROM dbo.Products p WHERE p.Sku = @Sku;
  RETURN @Rate;
END
GO
CREATE PROCEDURE etl.usp_LoadPosSales
AS
BEGIN
  INSERT INTO dbo.Sales (StoreId, Sku, SaleDate, NetAmount, GstAmount)
  SELECT t.StoreId, t.Sku, CAST(t.SoldAt AS date), t.Amount, t.Amount * dbo.fn_GstRate(t.Sku) / 100
  FROM [POS01].PosDb.pos.Transactions t
  JOIN dbo.Products p ON p.Sku = t.Sku
  WHERE t.PaymentMode IN ('CASH', 'CARD');
END
GO
