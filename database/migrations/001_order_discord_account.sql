-- =====================================================================
--  001: Akun Discord per order
--  - tb_order menyimpan akun Discord yang dipakai untuk order tersebut
--    (semua tiket akun game di order itu memakai akun ini).
--  - tb_customer.discord_id hanya default (akun terakhir dipakai), tidak lagi UNIQUE.
--  Jalankan sekali pada database yang sudah ada: USE db_toko_joki; lalu file ini.
-- =====================================================================

ALTER TABLE tb_order
    ADD COLUMN discord_user_id  VARCHAR(30) NULL AFTER customer_id,
    ADD COLUMN discord_username VARCHAR(50) NULL AFTER discord_user_id;

-- Nama index UNIQUE lama dicek dengan: SHOW INDEX FROM tb_customer WHERE Column_name = 'discord_id';
ALTER TABLE tb_customer
    DROP INDEX discord_id,
    ADD INDEX idx_customer_discord (discord_id);

-- Isi order lama dengan akun Discord pelanggan saat ini.
UPDATE tb_order
JOIN tb_customer ON tb_order.customer_id = tb_customer.customer_id
SET tb_order.discord_user_id  = tb_customer.discord_id,
    tb_order.discord_username = tb_customer.discord_username
WHERE tb_order.discord_user_id IS NULL;
