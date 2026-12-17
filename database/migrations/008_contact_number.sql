-- =====================================================================
--  008: Kontak pelanggan "Nomor" (bukan hanya nomor WhatsApp)
--  - tb_customer.contact_type: 'whatsapp' diganti 'number'. Data lama dipindah.
--  - Nomor baru disimpan angka saja (5-20 digit), awalan apa adanya.
--    Data lama (08xx) tetap cocok bila diketik 08xx.
--  Jalankan sekali pada database yang sudah ada: USE db_toko_joki; lalu file ini.
-- =====================================================================

ALTER TABLE tb_customer
    MODIFY COLUMN contact_type ENUM('whatsapp','number','email') NOT NULL;

UPDATE tb_customer
SET tb_customer.contact_type = 'number'
WHERE tb_customer.contact_type = 'whatsapp';

ALTER TABLE tb_customer
    MODIFY COLUMN contact_type ENUM('number','email') NOT NULL;

-- Cek: hanya 'number' dan 'email'.
SELECT tb_customer.contact_type, COUNT(*) AS jumlah
FROM tb_customer
GROUP BY tb_customer.contact_type;
