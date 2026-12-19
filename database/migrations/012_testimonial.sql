-- =====================================================================
--  012: Testimoni pelanggan (modal di Cek pesanan)
--  - Satu testimoni per stage per order: 'paid' = proses order & pelayanan,
--    'completed' = hasil joki.
--  - is_published = 0 sampai admin menampilkannya di pricelist.
--  Data lama tidak berubah. Jalankan sekali setelah 011, sebelum deploy:
--  USE db_toko_joki; lalu file ini.
-- =====================================================================

CREATE TABLE tb_testimonial (
    testimonial_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id       INT UNSIGNED NOT NULL,
    stage          ENUM('paid','completed') NOT NULL,
    rating         TINYINT      NOT NULL,
    comment        VARCHAR(500) NULL,
    display_name   VARCHAR(50)  NULL,                   -- NULL = shown as "Anonim"
    is_published   TINYINT(1)   NOT NULL DEFAULT 0,     -- moderated by an admin
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_testimonial_order_stage UNIQUE (order_id, stage),
    CONSTRAINT chk_testimonial_rating CHECK (rating BETWEEN 1 AND 5),
    CONSTRAINT fk_testimonial_order FOREIGN KEY (order_id) REFERENCES tb_order (order_id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    INDEX idx_testimonial_published (is_published, created_at)
) ENGINE=InnoDB;
