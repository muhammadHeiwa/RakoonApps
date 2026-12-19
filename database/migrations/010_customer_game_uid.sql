-- =====================================================================
--  010: Identitas pelanggan = UID game (bukan lagi nomor / email)
--  - tb_customer.contact_type + contact_value diganti game_uid
--    (UNIQUE, angka saja 5-20 digit; normalisasi di src/lib/game-uid.ts).
--  - UID pelanggan lama diambil dari akun game pertama di order-nya yang punya
--    UID valid. Tidak ada UID, atau UID yang sama didapat lebih dari satu
--    pelanggan -> NULL, diisi admin di Master data > Pelanggan. Selama NULL,
--    pelanggan itu belum bisa memakai cek pesanan publik.
--  - Nomor/email lama disimpan di tb_customer_contact_backup. Hapus tabel itu
--    bila semua UID sudah dilengkapi: DROP TABLE tb_customer_contact_backup;
--  - view_order_check memakai game_uid.
--  BACKUP database dulu. Jalankan sekali pada database yang sudah ada:
--  USE db_toko_joki; lalu file ini, bersamaan dengan deploy aplikasinya.
-- =====================================================================

CREATE TABLE tb_customer_contact_backup (
    customer_id   INT UNSIGNED NOT NULL PRIMARY KEY,
    contact_type  VARCHAR(10)  NOT NULL,
    contact_value VARCHAR(100) NOT NULL,
    candidate_uid VARCHAR(20)  NULL,             -- UID found in the customer's orders
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

INSERT INTO tb_customer_contact_backup (customer_id, contact_type, contact_value, candidate_uid)
SELECT tb_customer.customer_id,
       tb_customer.contact_type,
       tb_customer.contact_value,
       (SELECT tb_order_account.game_uid
        FROM tb_order_account
        JOIN tb_order ON tb_order_account.order_id = tb_order.order_id
        WHERE tb_order.customer_id = tb_customer.customer_id
          AND tb_order_account.game_uid REGEXP '^[0-9]{5,20}$'
        ORDER BY tb_order_account.order_account_id
        LIMIT 1)
FROM tb_customer;

ALTER TABLE tb_customer
    ADD COLUMN game_uid VARCHAR(20) NULL AFTER customer_name;

-- Hanya UID yang didapat tepat satu pelanggan.
UPDATE tb_customer
JOIN tb_customer_contact_backup ON tb_customer.customer_id = tb_customer_contact_backup.customer_id
SET tb_customer.game_uid = tb_customer_contact_backup.candidate_uid
WHERE tb_customer_contact_backup.candidate_uid IN (
    SELECT tb_customer_contact_backup.candidate_uid
    FROM tb_customer_contact_backup
    WHERE tb_customer_contact_backup.candidate_uid IS NOT NULL
    GROUP BY tb_customer_contact_backup.candidate_uid
    HAVING COUNT(*) = 1
);

-- Cek pesanan publik: filter order_code + game_uid (UID utama pelanggan).
CREATE OR REPLACE VIEW view_order_check AS
SELECT tb_order.order_code,
       tb_customer.game_uid,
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

-- Menghapus contact_value ikut menghapus index UNIQUE lamanya.
ALTER TABLE tb_customer
    ADD CONSTRAINT uq_customer_game_uid UNIQUE (game_uid),
    DROP COLUMN contact_type,
    DROP COLUMN contact_value;

-- Pelanggan yang UID-nya harus dilengkapi admin (hasil kosong = semua sudah punya UID).
SELECT tb_customer.customer_id,
       tb_customer.customer_name,
       tb_customer_contact_backup.contact_value,
       tb_customer_contact_backup.candidate_uid
FROM tb_customer
JOIN tb_customer_contact_backup ON tb_customer.customer_id = tb_customer_contact_backup.customer_id
WHERE tb_customer.game_uid IS NULL;
