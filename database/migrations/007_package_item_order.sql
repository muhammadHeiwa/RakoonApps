-- =====================================================================
--  007: Urutan isi paket = urutan saat ditambahkan
--  - tb_package_item.sort_order: posisi item di dalam paketnya (kecil lebih dulu).
--    Item baru diberi MAX(sort_order) + 1 di paket itu; ubah qty tidak mengubah posisi.
--  - Data lama diberi urutan sesuai tampilan sebelumnya (nama produk A-Z), supaya
--    tidak ada yang tiba-tiba berpindah posisi.
--  Jalankan sekali pada database yang sudah ada: USE db_toko_joki; lalu file ini.
-- =====================================================================

ALTER TABLE tb_package_item
    ADD COLUMN sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0 AFTER qty;

UPDATE tb_package_item
JOIN (
    SELECT tb_package_item.package_id,
           tb_package_item.item_product_id,
           ROW_NUMBER() OVER (
               PARTITION BY tb_package_item.package_id
               ORDER BY tb_product.product_name, tb_product.product_id
           ) AS position
    FROM tb_package_item
    JOIN tb_product ON tb_product.product_id = tb_package_item.item_product_id
) AS ranked_item
    ON ranked_item.package_id = tb_package_item.package_id
   AND ranked_item.item_product_id = tb_package_item.item_product_id
SET tb_package_item.sort_order = ranked_item.position;

-- Cek: urutan isi tiap paket.
SELECT tb_package_item.package_id, tb_package_item.sort_order, tb_product.product_name
FROM tb_package_item
JOIN tb_product ON tb_product.product_id = tb_package_item.item_product_id
ORDER BY tb_package_item.package_id, tb_package_item.sort_order;
