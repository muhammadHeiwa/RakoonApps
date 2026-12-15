-- =====================================================================
--  002: Urutan produk di pricelist
--  - tb_product.sort_order: urutan tampil produk di dalam kategorinya
--    (angka kecil tampil lebih dulu; seri diurutkan menurut nama).
--  - Data lama diberi nomor 1..n per kategori menurut nama produk, sehingga
--    tampilan pricelist sama dengan sebelum migrasi.
--  Jalankan sekali pada database yang sudah ada: USE db_toko_joki; lalu file ini.
-- =====================================================================

ALTER TABLE tb_product
    ADD COLUMN sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0 AFTER product_name;

-- product_rank adalah nama tabel turunan (wajib di MySQL), bukan alias tabel.
UPDATE tb_product
JOIN (
    SELECT tb_product.product_id,
           ROW_NUMBER() OVER (PARTITION BY tb_product.category_id ORDER BY tb_product.product_name, tb_product.product_id) AS position
    FROM tb_product
) AS product_rank ON tb_product.product_id = product_rank.product_id
SET tb_product.sort_order = product_rank.position,
    tb_product.updated_at = tb_product.updated_at; -- urutan bukan perubahan isi produk
