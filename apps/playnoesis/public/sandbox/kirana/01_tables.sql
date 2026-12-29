-- KiranaSales: fictional sample database for PlayNoesis.
CREATE TABLE dbo.Stores (StoreId int NOT NULL PRIMARY KEY, StoreName nvarchar(100) NOT NULL, Region nvarchar(40) NOT NULL);
GO
CREATE TABLE dbo.Products (Sku varchar(20) NOT NULL PRIMARY KEY, ProductName nvarchar(120) NOT NULL, HsnCode varchar(8) NOT NULL, CostPrice decimal(10,2) NOT NULL);
GO
CREATE TABLE dbo.Sales (
  SaleId bigint IDENTITY PRIMARY KEY,
  StoreId int NOT NULL REFERENCES dbo.Stores (StoreId),
  Sku varchar(20) NOT NULL REFERENCES dbo.Products (Sku),
  SaleDate date NOT NULL,
  NetAmount decimal(12,2) NOT NULL,
  GstAmount decimal(12,2) NOT NULL
);
GO
CREATE TABLE dbo.Sales_Backup_2019 (SaleId bigint, StoreId int, Sku varchar(20), SaleDate date, NetAmount decimal(12,2));
GO
CREATE TABLE dbo.PromoCodes_old (PromoCode varchar(20) PRIMARY KEY, DiscountPct decimal(5,2));
GO
CREATE TABLE rpt.DailyRevenue (RevenueDate date NOT NULL, StoreId int NOT NULL, Region nvarchar(40) NOT NULL, Revenue decimal(14,2) NOT NULL);
GO
