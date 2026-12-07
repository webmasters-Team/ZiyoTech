ALTER TABLE products
  ADD COLUMN discounted_price BIGINT,
  ADD COLUMN specifications TEXT NOT NULL DEFAULT '';

ALTER TABLE products
  ADD CONSTRAINT products_discounted_price_range_check
  CHECK (discounted_price IS NULL OR (discounted_price >= 0 AND discounted_price <= price));
