-- =====================================================================
--  004: Kontak pelanggan WhatsApp ATAU email
--  - tb_customer.whatsapp_number diganti contact_type + contact_value (UNIQUE).
--  - Nomor HP disimpan format 08xx (10–14 digit), email huruf kecil
--    (normalisasi di src/lib/contact.ts).
--  - view_order_check memakai contact_value.
--  Jalankan sekali pada database yang sudah ada: USE db_toko_joki; lalu file ini.
-- =====================================================================

ALTER TABLE tb_customer
    ADD COLUMN contact_type  ENUM('whatsapp','email') NULL AFTER customer_name,
    ADD COLUMN contact_value VARCHAR(100) NULL AFTER contact_type;

-- Semua data lama adalah nomor WhatsApp.
UPDATE tb_customer
SET tb_customer.contact_type  = 'whatsapp',
    tb_customer.contact_value = tb_customer.whatsapp_number;

-- Menghapus whatsapp_number ikut menghapus index UNIQUE-nya.
ALTER TABLE tb_customer
    MODIFY COLUMN contact_type  ENUM('whatsapp','email') NOT NULL,
    MODIFY COLUMN contact_value VARCHAR(100) NOT NULL,
    ADD CONSTRAINT uq_customer_contact UNIQUE (contact_value),
    DROP COLUMN whatsapp_number;

-- Cek pesanan publik: filter order_code + contact_value.
CREATE OR REPLACE VIEW view_order_check AS
SELECT tb_order.order_code,
       tb_customer.contact_value,
       tb_order.order_date,
       tb_order.order_status,
       tb_order.estimated_completion,
       tb_order_account.account_label,
       tb_order_detail.product_name,
       tb_order_detail.qty,
       tb_order_detail.subtotal,
       tb_order_detail.detail_status
FROM tb_order
JOIN tb_customer ON tb_order.customer_id = tb_customer.customer_id
JOIN tb_order_detail ON tb_order.order_id = tb_order_detail.order_id
JOIN tb_order_account ON tb_order_detail.order_account_id = tb_order_account.order_account_id;

-- Periksa nomor lama yang tidak sesuai aturan baru (10–14 digit, awalan 0); hasil kosong = aman.
SELECT tb_customer.customer_id, tb_customer.contact_value
FROM tb_customer
WHERE tb_customer.contact_type = 'whatsapp'
  AND NOT tb_customer.contact_value REGEXP '^0[0-9]{9,13}$';
