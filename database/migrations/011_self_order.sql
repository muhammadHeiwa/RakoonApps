-- =====================================================================
--  011: Self order pelanggan + konfirmasi bukti pembayaran
--  - tb_order.admin_id boleh NULL: NULL = order dibuat pelanggan sendiri.
--  - tb_payment_submission: bukti yang dikirim pelanggan dan menunggu admin.
--    Dikonfirmasi -> aplikasi membuat tb_payment, lalu trg_payment_after_insert
--    mengubah order menjadi 'paid' seperti biasa (trigger tidak berubah).
--    Ditolak -> alasan tampil di Cek pesanan, pelanggan bisa mengirim ulang.
--  Data lama tidak berubah. Jalankan sekali setelah 010, sebelum deploy:
--  USE db_toko_joki; lalu file ini.
-- =====================================================================

ALTER TABLE tb_order
    MODIFY COLUMN admin_id INT UNSIGNED NULL;

CREATE TABLE tb_payment_submission (
    submission_id     INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id          INT UNSIGNED  NOT NULL,
    amount            DECIMAL(12,2) NOT NULL,           -- amount typed by the customer
    proof_path        VARCHAR(255)  NULL,               -- moves to tb_payment when approved
    proof_deleted_at  DATETIME      NULL,
    submission_status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
    reject_reason     VARCHAR(255)  NULL,               -- shown to the customer
    submitted_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_by       INT UNSIGNED  NULL,               -- admin_id
    reviewed_at       DATETIME      NULL,
    CONSTRAINT fk_submission_order FOREIGN KEY (order_id) REFERENCES tb_order (order_id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_submission_admin FOREIGN KEY (reviewed_by) REFERENCES tb_admin (admin_id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    INDEX idx_submission_status (submission_status)
) ENGINE=InnoDB;
