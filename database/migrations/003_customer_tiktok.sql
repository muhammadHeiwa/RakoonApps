-- =====================================================================
--  003: Username TikTok pelanggan (opsional)
--  - tb_customer.tiktok_username: disimpan tanpa "@" dan spasi, huruf kecil.
--  - Index biasa (bukan UNIQUE) untuk pencarian di daftar pelanggan.
--  Jalankan sekali pada database yang sudah ada: USE db_toko_joki; lalu file ini.
-- =====================================================================

ALTER TABLE tb_customer
    ADD COLUMN tiktok_username VARCHAR(50) NULL AFTER discord_username,
    ADD INDEX idx_customer_tiktok (tiktok_username);
