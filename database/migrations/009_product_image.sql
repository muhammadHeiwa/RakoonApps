-- =====================================================================
--  009: Gambar produk + deskripsi di pricelist
--  - tb_product.image_url: URL gambar produk (https://, opsional). Tidak ikut
--    disalin saat rolling patch (produk patch baru mulai tanpa gambar).
--  - view_active_pricelist ditambah kolom description dan image_url.
--  Jalankan sekali pada database yang sudah ada: USE db_toko_joki; lalu file ini.
-- =====================================================================

ALTER TABLE tb_product
    ADD COLUMN image_url VARCHAR(500) NULL AFTER description;

CREATE OR REPLACE VIEW view_active_pricelist AS
WITH RECURSIVE category_path (category_id, game_id, path, is_active) AS (
    SELECT tb_category.category_id, tb_category.game_id,
           CAST(tb_category.category_name AS CHAR(500)), tb_category.is_active
    FROM tb_category
    WHERE tb_category.parent_id IS NULL
    UNION ALL
    SELECT tb_category.category_id, tb_category.game_id,
           CONCAT(category_path.path, ' > ', tb_category.category_name),
           tb_category.is_active * category_path.is_active
    FROM tb_category
    JOIN category_path ON tb_category.parent_id = category_path.category_id
)
SELECT tb_game.game_name,
       category_path.path AS category,
       tb_product.product_id,
       tb_product.product_name,
       tb_product.service_type,
       tb_product.unit,
       tb_product.price,
       tb_product.is_manual_price,
       tb_product.min_qty,
       tb_patch.version AS patch,
       tb_product.description,
       tb_product.image_url
FROM tb_product
JOIN category_path ON tb_product.category_id = category_path.category_id
JOIN tb_game ON category_path.game_id = tb_game.game_id
LEFT JOIN tb_patch ON tb_product.patch_id = tb_patch.patch_id
WHERE tb_product.is_active = 1
  AND category_path.is_active = 1
  AND tb_game.is_active = 1
  AND (tb_product.patch_id IS NULL OR tb_patch.is_active = 1);

-- Cek: kolom baru ada di view.
SHOW COLUMNS FROM view_active_pricelist LIKE 'image_url';
