-- =====================================================================
--  BOOSTING (JOKI) STORE DATABASE (MySQL 8)
--  Main game: Honkai: Star Rail, reusable for other games
-- =====================================================================

DROP DATABASE IF EXISTS db_toko_joki;
CREATE DATABASE db_toko_joki CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE db_toko_joki;

-- =====================================================================
--  1. MASTER DATA
-- =====================================================================

CREATE TABLE tb_game (
    game_id    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    game_code  VARCHAR(10)  NOT NULL UNIQUE,            -- HSR, GI, ZZZ
    game_name  VARCHAR(100) NOT NULL,
    is_active  TINYINT(1)   NOT NULL DEFAULT 1,
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE tb_patch (
    patch_id   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    game_id    INT UNSIGNED NOT NULL,
    version    VARCHAR(10)  NOT NULL,                   -- 4.7, 4.8
    start_date DATE         NOT NULL,
    end_date   DATE         NULL,
    is_active  TINYINT(1)   NOT NULL DEFAULT 1,
    CONSTRAINT uq_patch_game_version UNIQUE (game_id, version),
    CONSTRAINT fk_patch_game FOREIGN KEY (game_id) REFERENCES tb_game (game_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- Self-referencing category tree with unlimited depth:
-- Exploring > Planet A ; Endgame > MOC ; Event > Limited
CREATE TABLE tb_category (
    category_id   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    game_id       INT UNSIGNED NOT NULL,
    parent_id     INT UNSIGNED NULL,                    -- NULL = top-level category
    category_name VARCHAR(100) NOT NULL,
    sort_order    SMALLINT     NOT NULL DEFAULT 0,      -- display order on the pricelist
    is_active     TINYINT(1)   NOT NULL DEFAULT 1,
    archived_at   DATETIME     NULL,                    -- archived (hidden in master data); NULL = not archived
    CONSTRAINT fk_category_game FOREIGN KEY (game_id) REFERENCES tb_game (game_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_category_parent FOREIGN KEY (parent_id) REFERENCES tb_category (category_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE tb_product (
    product_id      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    category_id     INT UNSIGNED  NOT NULL,
    patch_id        INT UNSIGNED  NULL,                 -- NULL = not part of patch rolling
    product_name    VARCHAR(150)  NOT NULL,
    sort_order      SMALLINT UNSIGNED NOT NULL DEFAULT 0, -- display order within its category (pricelist)
    service_type    ENUM('one_time','duration','package') NOT NULL DEFAULT 'one_time',
    unit            ENUM('item','day') NOT NULL DEFAULT 'item',
    progress_tracking ENUM('none','daily','weekly') NOT NULL DEFAULT 'none', -- progress log: none, per day, or per week
    price           DECIMAL(12,2) NULL,                 -- per unit; NULL when is_manual_price = 1
    is_manual_price TINYINT(1)    NOT NULL DEFAULT 0,   -- 1 = admin sets the price per order (character build)
    min_qty         SMALLINT UNSIGNED NOT NULL DEFAULT 1, -- e.g. daily requires at least 7 days
    estimated_hours DECIMAL(6,2)  NULL,                 -- estimated work time per unit
    description     TEXT          NULL,
    image_url       VARCHAR(500)  NULL,                 -- product image URL (https), shown in pricelist; not copied by rolling patch
    is_active       TINYINT(1)    NOT NULL DEFAULT 1,
    archived_at     DATETIME      NULL,                 -- archived (hidden in master data); NULL = not archived
    created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_product_price CHECK (is_manual_price = 1 OR price IS NOT NULL),
    CONSTRAINT fk_product_category FOREIGN KEY (category_id) REFERENCES tb_category (category_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_product_patch FOREIGN KEY (patch_id) REFERENCES tb_patch (patch_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    INDEX idx_product_active (is_active)
) ENGINE=InnoDB;

-- Contents of a product with service_type 'package' (one-patch bundle)
CREATE TABLE tb_package_item (
    package_id      INT UNSIGNED NOT NULL,              -- product with service_type 'package'
    item_product_id INT UNSIGNED NOT NULL,              -- product included in the package
    qty             SMALLINT UNSIGNED NOT NULL DEFAULT 1,
    sort_order      SMALLINT UNSIGNED NOT NULL DEFAULT 0, -- position inside the package (order added)
    PRIMARY KEY (package_id, item_product_id),
    CONSTRAINT fk_package_item_package FOREIGN KEY (package_id) REFERENCES tb_product (product_id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_package_item_product FOREIGN KEY (item_product_id) REFERENCES tb_product (product_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- =====================================================================
--  2. USERS
-- =====================================================================

CREATE TABLE tb_admin (
    admin_id      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    username      VARCHAR(50)  NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,                -- bcrypt hash, never the plain password
    admin_name    VARCHAR(100) NOT NULL,
    role          ENUM('owner','admin') NOT NULL DEFAULT 'admin', -- owner can see sales charts
    is_active     TINYINT(1)   NOT NULL DEFAULT 1,
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE tb_customer (
    customer_id      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    customer_name    VARCHAR(100) NOT NULL,
    game_uid         VARCHAR(20)  NULL,                 -- main game UID (digits only, 5-20), customer identity; NULL = old customer, not filled in yet
    discord_id       VARCHAR(30)  NULL,                 -- default: Discord account used most recently
    discord_username VARCHAR(50)  NULL,
    tiktok_username  VARCHAR(50)  NULL,                 -- optional, stored without "@", lowercase
    created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_customer_game_uid UNIQUE (game_uid),
    INDEX idx_customer_discord (discord_id),
    INDEX idx_customer_tiktok (tiktok_username)
) ENGINE=InnoDB;

-- =====================================================================
--  3. TRANSACTIONS
-- =====================================================================

CREATE TABLE tb_order (
    order_id                 INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_code               VARCHAR(20)   NOT NULL UNIQUE, -- KRD{yyyymmdd}{daily count 3 digits}{5 random chars}, e.g. KRD20261213001ANB9P
    customer_id              INT UNSIGNED  NOT NULL,
    discord_user_id          VARCHAR(30)   NULL,            -- Discord account for this order (all its tickets)
    discord_username         VARCHAR(50)   NULL,
    admin_id                 INT UNSIGNED  NULL,            -- admin who entered the order; NULL = self order by the customer
    game_id                  INT UNSIGNED  NOT NULL,
    order_date               DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    total_price              DECIMAL(12,2) NOT NULL DEFAULT 0,
    estimated_completion     DATETIME      NULL,
    order_status             ENUM('pending_payment','paid','in_progress','completed','cancelled')
                             NOT NULL DEFAULT 'pending_payment',
    notes                    TEXT          NULL,
    CONSTRAINT fk_order_customer FOREIGN KEY (customer_id) REFERENCES tb_customer (customer_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_order_admin FOREIGN KEY (admin_id) REFERENCES tb_admin (admin_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_order_game FOREIGN KEY (game_id) REFERENCES tb_game (game_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    INDEX idx_order_status (order_status),
    INDEX idx_order_date (order_date)
) ENGINE=InnoDB;

-- One order can cover several game accounts of the same customer.
-- Login credentials are NOT stored; they are sent through a Discord ticket.
CREATE TABLE tb_order_account (
    order_account_id  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id          INT UNSIGNED NOT NULL,
    account_label     VARCHAR(50)  NOT NULL,            -- "Akun 1", "Akun utama"
    game_uid          VARCHAR(20)  NULL,
    game_server       VARCHAR(20)  NULL,                -- Asia, America, Europe, TW/HK/MO
    discord_ticket_id VARCHAR(30)  NULL,                -- Discord channel id of the private ticket
    ticket_closed_at  DATETIME     NULL,
    CONSTRAINT fk_order_account_order FOREIGN KEY (order_id) REFERENCES tb_order (order_id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE tb_order_detail (
    order_detail_id  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id         INT UNSIGNED  NOT NULL,
    order_account_id INT UNSIGNED  NOT NULL,
    parent_detail_id INT UNSIGNED  NULL,                -- filled for items split out of a package line
    product_id       INT UNSIGNED  NOT NULL,
    product_name     VARCHAR(150)  NOT NULL,            -- copied at order time
    unit_price       DECIMAL(12,2) NOT NULL,            -- copied at order time / set manually
    qty              SMALLINT UNSIGNED NOT NULL DEFAULT 1, -- number of items or number of days
    subtotal         DECIMAL(12,2) AS (unit_price * qty) STORED,
    start_date       DATE          NULL,
    end_date         DATE          NULL,
    detail_status    ENUM('queued','in_progress','completed','cancelled') NOT NULL DEFAULT 'queued',
    CONSTRAINT fk_order_detail_order FOREIGN KEY (order_id) REFERENCES tb_order (order_id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_order_detail_account FOREIGN KEY (order_account_id) REFERENCES tb_order_account (order_account_id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_order_detail_parent FOREIGN KEY (parent_detail_id) REFERENCES tb_order_detail (order_detail_id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_order_detail_product FOREIGN KEY (product_id) REFERENCES tb_product (product_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE tb_payment (
    payment_id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id            INT UNSIGNED  NOT NULL,
    payment_method      ENUM('qris','bank_transfer') NOT NULL,
    amount              DECIMAL(12,2) NOT NULL,         -- always the order total (sales), never includes the tip
    tip_amount          DECIMAL(12,2) NOT NULL DEFAULT 0, -- tip confirmed by the admin
    proof_path          VARCHAR(255)  NULL,             -- file location in storage; NULL after the file is purged
    proof_deleted_at    DATETIME      NULL,             -- proof files are purged 30-40 days after payment
    payment_date        DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    uploaded_by         INT UNSIGNED  NULL,             -- admin_id
    CONSTRAINT chk_payment_tip CHECK (tip_amount >= 0),
    CONSTRAINT uq_payment_order UNIQUE (order_id),      -- full payment only, one payment per order
    CONSTRAINT fk_payment_order FOREIGN KEY (order_id) REFERENCES tb_order (order_id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_payment_admin FOREIGN KEY (uploaded_by) REFERENCES tb_admin (admin_id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- Payment proof sent by the customer (DANA static QR), waiting for an admin.
-- Approved -> the app inserts tb_payment, which fires the trigger below.
CREATE TABLE tb_payment_submission (
    submission_id     INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id          INT UNSIGNED  NOT NULL,
    amount            DECIMAL(12,2) NOT NULL,           -- amount typed by the customer (order total + tip)
    tip_amount        DECIMAL(12,2) NOT NULL DEFAULT 0, -- tip stated by the customer
    proof_path        VARCHAR(255)  NULL,               -- moves to tb_payment when approved
    proof_deleted_at  DATETIME      NULL,
    submission_status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
    reject_reason     VARCHAR(255)  NULL,               -- shown to the customer
    submitted_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_by       INT UNSIGNED  NULL,               -- admin_id
    reviewed_at       DATETIME      NULL,
    CONSTRAINT chk_submission_tip CHECK (tip_amount >= 0),
    CONSTRAINT fk_submission_order FOREIGN KEY (order_id) REFERENCES tb_order (order_id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_submission_admin FOREIGN KEY (reviewed_by) REFERENCES tb_admin (admin_id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    INDEX idx_submission_status (submission_status)
) ENGINE=InnoDB;

-- Uploading the payment proof marks the order as paid
DELIMITER //
CREATE TRIGGER trg_payment_after_insert
AFTER INSERT ON tb_payment
FOR EACH ROW
BEGIN
    UPDATE tb_order
    SET tb_order.order_status = 'paid'
    WHERE tb_order.order_id = NEW.order_id
      AND tb_order.order_status = 'pending_payment';
END//
DELIMITER ;

-- Customer testimonial from the order check page, one per stage per order:
-- 'paid' = order process & service, 'completed' = boosting result.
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

-- Progress log for products with progress_tracking 'daily' (one row per day)
-- or 'weekly' (one row per week; log_date = first day of that week = start_date + 7 x (n-1))
CREATE TABLE tb_progress_log (
    progress_id     INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_detail_id INT UNSIGNED NOT NULL,
    log_date        DATE         NOT NULL,
    progress_status ENUM('done','missed') NOT NULL,
    notes           VARCHAR(255) NULL,
    confirmed_by    INT UNSIGNED NULL,                  -- admin_id who recorded this log
    confirmed_at    DATETIME     NULL,
    CONSTRAINT uq_progress_log UNIQUE (order_detail_id, log_date),
    CONSTRAINT fk_progress_log_admin FOREIGN KEY (confirmed_by) REFERENCES tb_admin (admin_id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_progress_log_detail FOREIGN KEY (order_detail_id) REFERENCES tb_order_detail (order_detail_id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
--  4. VIEWS
-- =====================================================================

-- Active pricelist for the public page, with the full category path
CREATE VIEW view_active_pricelist AS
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

-- Order lookup for customers (filter by order_code + main game UID)
CREATE VIEW view_order_check AS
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

-- Admin work list: paid or in-progress orders
CREATE VIEW view_ongoing_orders AS
SELECT tb_order.order_code,
       tb_customer.customer_name,
       tb_order_account.account_label,
       tb_order_account.game_uid,
       tb_order_detail.product_name,
       tb_order_detail.qty,
       tb_order_detail.detail_status,
       tb_order.estimated_completion
FROM tb_order
JOIN tb_customer ON tb_order.customer_id = tb_customer.customer_id
JOIN tb_order_detail ON tb_order.order_id = tb_order_detail.order_id
JOIN tb_order_account ON tb_order_detail.order_account_id = tb_order_account.order_account_id
WHERE tb_order.order_status IN ('paid','in_progress')
  AND tb_order_detail.detail_status IN ('queued','in_progress');

-- Monthly revenue (paid orders that were not cancelled)
CREATE VIEW view_monthly_revenue AS
SELECT DATE_FORMAT(tb_payment.payment_date, '%Y-%m') AS month,
       COUNT(tb_payment.order_id) AS total_orders,
       SUM(tb_payment.amount) AS total_revenue,
       SUM(tb_payment.tip_amount) AS total_tip
FROM tb_payment
JOIN tb_order ON tb_payment.order_id = tb_order.order_id
WHERE tb_order.order_status <> 'cancelled'
GROUP BY DATE_FORMAT(tb_payment.payment_date, '%Y-%m');

-- Best-selling products (excluding cancelled orders)
CREATE VIEW view_best_selling_products AS
SELECT tb_product.product_id,
       tb_product.product_name,
       COUNT(tb_order_detail.order_detail_id) AS times_ordered,
       SUM(tb_order_detail.qty) AS total_qty,
       SUM(tb_order_detail.subtotal) AS total_revenue
FROM tb_order_detail
JOIN tb_product ON tb_order_detail.product_id = tb_product.product_id
JOIN tb_order ON tb_order_detail.order_id = tb_order.order_id
WHERE tb_order.order_status <> 'cancelled'
GROUP BY tb_product.product_id, tb_product.product_name;

-- Summary per customer
CREATE VIEW view_customer_summary AS
SELECT tb_customer.customer_id,
       tb_customer.customer_name,
       COUNT(tb_order.order_id) AS total_orders,
       COALESCE(SUM(tb_order.total_price), 0) AS total_spent,
       MAX(tb_order.order_date) AS last_order_date
FROM tb_customer
LEFT JOIN tb_order ON tb_customer.customer_id = tb_order.customer_id
     AND tb_order.order_status <> 'cancelled'
GROUP BY tb_customer.customer_id, tb_customer.customer_name;

-- Daily/weekly progress: slots done vs missed (target = qty days or weeks)
CREATE VIEW view_duration_progress AS
SELECT tb_order.order_code,
       tb_order_account.account_label,
       tb_order_detail.order_detail_id,
       tb_order_detail.product_name,
       tb_product.progress_tracking AS tracking,
       tb_order_detail.qty AS target,
       tb_order_detail.start_date,
       SUM(CASE WHEN tb_progress_log.progress_status = 'done' THEN 1 ELSE 0 END) AS done_count,
       SUM(CASE WHEN tb_progress_log.progress_status = 'missed' THEN 1 ELSE 0 END) AS missed_count
FROM tb_order_detail
JOIN tb_product ON tb_order_detail.product_id = tb_product.product_id
JOIN tb_order ON tb_order_detail.order_id = tb_order.order_id
JOIN tb_order_account ON tb_order_detail.order_account_id = tb_order_account.order_account_id
LEFT JOIN tb_progress_log ON tb_order_detail.order_detail_id = tb_progress_log.order_detail_id
WHERE tb_product.progress_tracking IN ('daily','weekly')
GROUP BY tb_order.order_code, tb_order_account.account_label, tb_order_detail.order_detail_id,
         tb_order_detail.product_name, tb_product.progress_tracking, tb_order_detail.qty, tb_order_detail.start_date;

-- =====================================================================
--  5. SAMPLE DATA
-- =====================================================================

INSERT INTO tb_game (game_code, game_name) VALUES ('HSR', 'Honkai: Star Rail');

INSERT INTO tb_patch (game_id, version, start_date, end_date, is_active) VALUES
(1, '4.7', '2026-10-22', '2026-12-02', 0),
(1, '4.8', '2026-12-03', NULL, 1);

INSERT INTO tb_category (category_id, game_id, parent_id, category_name, sort_order) VALUES
(1, 1, NULL, 'Exploring', 1),
(2, 1, 1,    'Planet A', 1),
(3, 1, 1,    'Planet B', 2),
(4, 1, NULL, 'Endgame', 2),
(5, 1, 4,    'Memory of Chaos', 1),
(6, 1, 4,    'Apocalyptic Shadow', 2),
(7, 1, 4,    'Pure Fiction', 3),
(8, 1, 4,    'Anomaly Arbitration', 4),
(9, 1, NULL, 'Event', 3),
(10, 1, 9,   'Limited', 1),
(11, 1, 9,   'Non-Limited', 2),
(12, 1, NULL, 'Daily', 4),
(13, 1, NULL, 'Build', 5),
(14, 1, NULL, 'Paket Patch', 6),
(15, 1, NULL, 'Weekly Commission', 7);

INSERT INTO tb_product (product_id, category_id, patch_id, product_name, service_type, unit, price, is_manual_price, min_qty, estimated_hours, is_active) VALUES
(1,  2,  NULL, 'Planet A - Area 1',          'one_time', 'item', 10000,  0, 1, 2,    1),
(2,  2,  NULL, 'Planet A - Area 8',          'one_time', 'item', 10000,  0, 1, 2,    1),
(3,  3,  NULL, 'Planet B - Area 1',          'one_time', 'item', 15000,  0, 1, 3,    1),
(4,  5,  1,    'MOC 4.7 Starward',           'one_time', 'item', 35000,  0, 1, 3,    0),
(5,  5,  2,    'MOC 4.8 Starward',           'one_time', 'item', 35000,  0, 1, 3,    1),
(6,  5,  2,    'MOC 4.8 Non-Starward',       'one_time', 'item', 25000,  0, 1, 2,    1),
(7,  6,  2,    'AS 4.8 Starward',            'one_time', 'item', 30000,  0, 1, 2,    1),
(8,  7,  2,    'PF 4.8 Starward',            'one_time', 'item', 30000,  0, 1, 2,    1),
(9,  8,  2,    'AA 4.8 Clear',               'one_time', 'item', 40000,  0, 1, 3,    1),
(10, 10, 2,    'Event Limited 4.8 - Semua',  'one_time', 'item', 50000,  0, 1, 5,    1),
(11, 11, NULL, 'Event Non-Limited - Contoh', 'one_time', 'item', 20000,  0, 1, 2,    1),
(12, 12, NULL, 'Daily',                      'duration', 'day',  3000,   0, 7, 0.5,  1),
(13, 12, NULL, 'Daily + Weekly Quest',       'duration', 'day',  4000,   0, 7, 0.75, 1),
(14, 13, NULL, 'Joki Build Karakter',        'one_time', 'item', NULL,   1, 1, NULL, 1),
(15, 14, 2,    'Paket Full Patch 4.8',       'package',  'item', 350000, 0, 1, NULL, 1),
(16, 15, NULL, 'Divergent Universe Mingguan', 'one_time', 'item', 15000,  0, 1, 1,    1);

-- Progress tracking: per-day products are logged daily, Weekly Commission weekly
UPDATE tb_product SET tb_product.progress_tracking = 'daily' WHERE tb_product.unit = 'day';
UPDATE tb_product SET tb_product.progress_tracking = 'weekly' WHERE tb_product.product_id = 16;

-- Initial display order: 1..n per category by product name
UPDATE tb_product
JOIN (
    SELECT tb_product.product_id,
           ROW_NUMBER() OVER (PARTITION BY tb_product.category_id ORDER BY tb_product.product_name, tb_product.product_id) AS position
    FROM tb_product
) AS product_rank ON tb_product.product_id = product_rank.product_id
SET tb_product.sort_order = product_rank.position,
    tb_product.updated_at = tb_product.updated_at;

INSERT INTO tb_package_item (package_id, item_product_id, qty, sort_order) VALUES
(15, 13, 42, 1),   -- daily + weekly for one patch (6 weeks)
(15, 5, 1, 2),
(15, 7, 1, 3),
(15, 8, 1, 4),
(15, 9, 1, 5),
(15, 10, 1, 6);

INSERT INTO tb_admin (username, password_hash, admin_name, role) VALUES
('owner', '$2y$10$contohhashbcryptbukanpasswordasli', 'Pemilik Toko', 'owner'),
('admin', '$2y$10$contohhashbcryptbukanpasswordasli', 'Admin Utama', 'admin');

INSERT INTO tb_customer (customer_name, game_uid, discord_id, discord_username, tiktok_username) VALUES
('Budi',  '800123456', '100000000000000001', 'budi_trailblazer', 'budi.trailblazer'),
('Sinta', '801112223', '100000000000000002', 'sinta.hsr', NULL);

-- Budi's order: 2 accounts in a single order
INSERT INTO tb_order (order_code, customer_id, discord_user_id, discord_username, admin_id, game_id, order_date, total_price, estimated_completion, order_status) VALUES
('KRD20261205001ANB9P', 1, '100000000000000001', 'budi_trailblazer', 2, 1, '2026-12-05 10:00:00', 160000, '2027-01-03 22:00:00', 'pending_payment'),
('KRD20261210001QX7TM', 2, '100000000000000002', 'sinta.hsr', 2, 1, '2026-12-10 19:30:00', 120000, '2026-12-11 22:00:00', 'pending_payment'),
('KRD20261210002H4ZKD', 2, '100000000000000003', 'sinta.alt', 2, 1, '2026-12-10 20:05:00', 350000, '2027-01-14 22:00:00', 'pending_payment');

INSERT INTO tb_order_account (order_id, account_label, game_uid, game_server, discord_ticket_id) VALUES
(1, 'Akun 1',     '800123456', 'Asia', '200000000000000001'),
(1, 'Akun 2',     '800654321', 'Asia', '200000000000000002'),
(2, 'Akun utama', '801112223', 'Asia', '200000000000000003'),
(3, 'Akun utama', '801112223', 'Asia', '200000000000000004');

INSERT INTO tb_order_detail (order_id, order_account_id, product_id, product_name, unit_price, qty, start_date, detail_status) VALUES
(1, 1, 5,  'MOC 4.8 Starward',    35000, 1,  '2026-12-05', 'completed'),
(1, 2, 5,  'MOC 4.8 Starward',    35000, 1,  '2026-12-06', 'in_progress'),
(1, 2, 12, 'Daily',               3000,  30, '2026-12-05', 'in_progress'),
(2, 3, 14, 'Joki Build Karakter', 80000, 1,  NULL,         'queued'),
(2, 3, 9,  'AA 4.8 Clear',        40000, 1,  NULL,         'queued'),
(3, 4, 15, 'Paket Full Patch 4.8', 350000, 1, '2026-12-11', 'in_progress');

-- A package line is split into child lines (price 0, the price stays on the package line)
INSERT INTO tb_order_detail (order_id, order_account_id, parent_detail_id, product_id, product_name, unit_price, qty, start_date, detail_status) VALUES
(3, 4, 6, 13, 'Daily + Weekly Quest', 0, 42, '2026-12-11', 'in_progress'),
(3, 4, 6, 5,  'MOC 4.8 Starward',     0, 1,  NULL,         'queued'),
(3, 4, 6, 7,  'AS 4.8 Starward',      0, 1,  NULL,         'queued'),
(3, 4, 6, 8,  'PF 4.8 Starward',      0, 1,  NULL,         'queued'),
(3, 4, 6, 9,  'AA 4.8 Clear',         0, 1,  NULL,         'queued'),
(3, 4, 6, 10, 'Event Limited 4.8 - Semua', 0, 1, NULL,     'queued');

-- Inserting the payment fires trg_payment_after_insert -> order 1 becomes 'paid'
INSERT INTO tb_payment (order_id, payment_method, amount, proof_path, payment_date, uploaded_by) VALUES
(1, 'qris', 160000, 'proofs/2026/12/KRD20261205001ANB9P.webp', '2026-12-05 10:15:00', 2);

INSERT INTO tb_payment (order_id, payment_method, amount, proof_path, payment_date, uploaded_by) VALUES
(3, 'bank_transfer', 350000, 'proofs/2026/12/KRD20261210002H4ZKD.webp', '2026-12-10 20:10:00', 2);

-- Admin starts working on them (manual status change)
UPDATE tb_order SET tb_order.order_status = 'in_progress' WHERE tb_order.order_id IN (1, 3);

INSERT INTO tb_progress_log (order_detail_id, log_date, progress_status, notes, confirmed_by, confirmed_at) VALUES
(3, '2026-12-05', 'done',   NULL, 2, '2026-12-05 21:00:00'),
(3, '2026-12-06', 'done',   NULL, 2, '2026-12-06 21:00:00'),
(3, '2026-12-07', 'missed', 'Akun sedang dipakai pelanggan', 2, '2026-12-07 21:00:00'),
(3, '2026-12-08', 'done',   NULL, 2, '2026-12-08 21:00:00');

-- =====================================================================
--  6. USAGE EXAMPLES
-- =====================================================================

-- Purge payment proofs older than 40 days (run daily by cron after deleting the files)
-- UPDATE tb_payment SET tb_payment.proof_path = NULL, tb_payment.proof_deleted_at = NOW()
-- WHERE tb_payment.proof_deleted_at IS NULL AND tb_payment.payment_date < NOW() - INTERVAL 40 DAY;

-- Patch rolling: deactivate every product from patch 4.7
-- UPDATE tb_product SET tb_product.is_active = 0 WHERE tb_product.patch_id = 1;

-- Customer order lookup
-- SELECT * FROM view_order_check
-- WHERE view_order_check.order_code = 'KRD20261205001ANB9P' AND view_order_check.game_uid = '800123456';
