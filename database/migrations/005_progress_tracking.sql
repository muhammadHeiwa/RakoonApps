-- =====================================================================
--  005: Pelacakan progres harian / mingguan
--  - tb_product.progress_tracking: none / daily / weekly (menggantikan service_type
--    sebagai penentu item yang dicatat progresnya).
--  - tb_progress_log dipakai untuk keduanya. Weekly: satu baris = satu minggu,
--    log_date = tanggal mulai minggu itu (start_date + 7 x (n-1)).
--  - tb_progress_log.confirmed_by / confirmed_at: admin yang mencatat dan kapan.
--  - view_duration_progress memakai progress_tracking, kolom tracking + target (= qty).
--  Jalankan sekali pada database yang sudah ada: USE db_toko_joki; lalu file ini.
-- =====================================================================

ALTER TABLE tb_product
    ADD COLUMN progress_tracking ENUM('none','daily','weekly') NOT NULL DEFAULT 'none' AFTER unit;

-- Produk per hari -> harian. updated_at dipertahankan (bukan perubahan isi produk).
UPDATE tb_product
SET tb_product.progress_tracking = 'daily',
    tb_product.updated_at = tb_product.updated_at
WHERE tb_product.unit = 'day';

-- Produk di kategori (atau sub-kategori) "Weekly Commission" -> mingguan.
-- category_path adalah nama CTE dan weekly_category nama tabel turunan (wajib di MySQL), bukan alias tabel.
UPDATE tb_product
JOIN (
    WITH RECURSIVE category_path (category_id, path) AS (
        SELECT tb_category.category_id, CAST(tb_category.category_name AS CHAR(500))
        FROM tb_category
        WHERE tb_category.parent_id IS NULL
        UNION ALL
        SELECT tb_category.category_id, CONCAT(category_path.path, ' > ', tb_category.category_name)
        FROM tb_category
        JOIN category_path ON tb_category.parent_id = category_path.category_id
    )
    SELECT category_path.category_id
    FROM category_path
    WHERE category_path.path LIKE '%Weekly Commission%'
) AS weekly_category ON tb_product.category_id = weekly_category.category_id
SET tb_product.progress_tracking = 'weekly',
    tb_product.updated_at = tb_product.updated_at
WHERE tb_product.unit <> 'day'
  AND tb_product.service_type <> 'package';

-- Nama memuat "Mingguan" / "Weekly" -> mingguan (produk per hari seperti "Daily + Weekly Quest" tetap harian).
UPDATE tb_product
SET tb_product.progress_tracking = 'weekly',
    tb_product.updated_at = tb_product.updated_at
WHERE tb_product.unit <> 'day'
  AND tb_product.service_type <> 'package'
  AND (tb_product.product_name LIKE '%Mingguan%' OR tb_product.product_name LIKE '%Weekly%');

ALTER TABLE tb_progress_log
    ADD COLUMN confirmed_by INT UNSIGNED NULL AFTER notes,
    ADD COLUMN confirmed_at DATETIME     NULL AFTER confirmed_by,
    ADD CONSTRAINT fk_progress_log_admin FOREIGN KEY (confirmed_by) REFERENCES tb_admin (admin_id)
        ON UPDATE CASCADE ON DELETE SET NULL;

-- Rekap progres item harian & mingguan.
CREATE OR REPLACE VIEW view_duration_progress AS
SELECT tb_order.order_code,
       tb_order_account.account_label,
       tb_order_detail.order_detail_id,
       tb_order_detail.product_name,
       tb_product.progress_tracking AS tracking,
       tb_order_detail.qty AS target,
       tb_order_detail.start_date,
       SUM(CASE WHEN tb_progress_log.progress_status = 'done' THEN 1 ELSE 0 END) AS done_count,
       SUM(CASE WHEN tb_progress_log.progress_status = 'missed' THEN 1 ELSE 0 END) AS missed_count
FROM tb_order_detail
JOIN tb_product ON tb_order_detail.product_id = tb_product.product_id
JOIN tb_order ON tb_order_detail.order_id = tb_order.order_id
JOIN tb_order_account ON tb_order_detail.order_account_id = tb_order_account.order_account_id
LEFT JOIN tb_progress_log ON tb_order_detail.order_detail_id = tb_progress_log.order_detail_id
WHERE tb_product.progress_tracking IN ('daily','weekly')
GROUP BY tb_order.order_code, tb_order_account.account_label, tb_order_detail.order_detail_id,
         tb_order_detail.product_name, tb_product.progress_tracking, tb_order_detail.qty, tb_order_detail.start_date;

-- Hasil klasifikasi untuk diperiksa.
SELECT tb_product.progress_tracking, tb_product.product_id, tb_product.product_name, tb_product.is_active
FROM tb_product
WHERE tb_product.progress_tracking <> 'none'
ORDER BY tb_product.progress_tracking, tb_product.product_name;
