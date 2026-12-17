-- 006: arsip kategori & produk.
-- Kategori/produk nonaktif yang sudah punya transaksi tidak bisa dihapus (riwayat order,
-- laporan, dan dashboard masih memakainya). Arsip menyembunyikannya dari Master data
-- tanpa menghapus data. archived_at NULL = tidak diarsip.
-- Mengarsip kategori mencap kategori itu, semua sub-kategori, dan produk di dalamnya
-- dengan waktu yang sama; memulihkan menghapus cap dengan waktu yang sama itu.

ALTER TABLE tb_category
    ADD COLUMN archived_at DATETIME NULL AFTER is_active;

ALTER TABLE tb_product
    ADD COLUMN archived_at DATETIME NULL AFTER is_active;

-- Cek: semua kategori & produk masih belum diarsip.
SELECT
    (SELECT COUNT(*) FROM tb_category WHERE tb_category.archived_at IS NULL) AS kategori,
    (SELECT COUNT(*) FROM tb_product WHERE tb_product.archived_at IS NULL) AS produk;
