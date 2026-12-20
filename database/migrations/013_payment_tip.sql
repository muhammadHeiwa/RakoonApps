-- =====================================================================
--  013: Tip pelanggan saat membayar
--  - tb_payment_submission.tip_amount: tip yang dinyatakan pelanggan saat kirim
--    bukti (nominal kirim = total_price + tip).
--  - tb_payment.tip_amount: tip yang dikonfirmasi admin. tb_payment.amount TETAP
--    total order (penjualan), jadi Total diterima = amount + tip_amount.
--  - view_monthly_revenue: tambah total_tip.
--  Trigger trg_payment_after_insert tidak berubah. Data lama: tip = 0.
--  Jalankan sekali setelah 012, sebelum deploy:
--  USE db_toko_joki; lalu file ini.
-- =====================================================================

ALTER TABLE tb_payment
    ADD COLUMN tip_amount DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER amount,
    ADD CONSTRAINT chk_payment_tip CHECK (tip_amount >= 0);

ALTER TABLE tb_payment_submission
    ADD COLUMN tip_amount DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER amount,
    ADD CONSTRAINT chk_submission_tip CHECK (tip_amount >= 0);

CREATE OR REPLACE VIEW view_monthly_revenue AS
SELECT DATE_FORMAT(tb_payment.payment_date, '%Y-%m') AS month,
       COUNT(tb_payment.order_id) AS total_orders,
       SUM(tb_payment.amount) AS total_revenue,
       SUM(tb_payment.tip_amount) AS total_tip
FROM tb_payment
JOIN tb_order ON tb_payment.order_id = tb_order.order_id
WHERE tb_order.order_status <> 'cancelled'
GROUP BY DATE_FORMAT(tb_payment.payment_date, '%Y-%m');
