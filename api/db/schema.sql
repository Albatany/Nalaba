-- Idempoten. Dijalankan aplikasi sendiri pada permintaan pertama, lihat db/__init__.py.

-- Sidik skema yang sudah terpasang, supaya proses baru tidak mengulang migrasi.
CREATE TABLE IF NOT EXISTS skema (sidik text PRIMARY KEY);

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash bytea NOT NULL UNIQUE,
  contoh boolean NOT NULL DEFAULT false,
  target_margin_bp int NOT NULL,
  maks_naik_bp int NOT NULL,
  biaya_proses bigint NOT NULL,
  -- Naik setiap data atau tarif berubah. Usulan dari versi lama tidak bisa diterapkan.
  versi int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '48 hours'
);
CREATE INDEX IF NOT EXISTS sessions_expires_at ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS products (
  session_id uuid NOT NULL REFERENCES sessions ON DELETE CASCADE,
  sku text NOT NULL,
  urutan int NOT NULL,
  nama text NOT NULL,
  harga_awal bigint NOT NULL,
  harga_jual bigint NOT NULL,
  unit int NOT NULL,
  pesanan numeric(14, 4) NOT NULL,
  voucher_unit bigint NOT NULL,
  retur_unit int NOT NULL,
  hpp bigint,
  kemasan bigint NOT NULL,
  iklan_total bigint NOT NULL,
  biaya_retur_total bigint NOT NULL,
  PRIMARY KEY (session_id, sku)
);

CREATE TABLE IF NOT EXISTS fee_rules (
  session_id uuid NOT NULL REFERENCES sessions ON DELETE CASCADE,
  urutan int NOT NULL,
  nama text NOT NULL,
  tarif_bp int NOT NULL,
  batas_rp bigint,
  PRIMARY KEY (session_id, urutan)
);

CREATE TABLE IF NOT EXISTS runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES sessions ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'berjalan' CHECK (status IN ('berjalan', 'menunggu', 'selesai', 'batal', 'gagal')),
  tujuan text NOT NULL,
  target_margin_bp int NOT NULL,
  maks_naik_bp int NOT NULL,
  penjelasan_oleh text NOT NULL DEFAULT 'templat',
  ringkasan text NOT NULL DEFAULT '',
  jejak jsonb NOT NULL DEFAULT '[]',
  tanpa_usulan jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS runs_session ON runs (session_id, created_at DESC);

CREATE TABLE IF NOT EXISTS proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES runs ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES sessions ON DELETE CASCADE,
  versi int NOT NULL,
  urutan int NOT NULL,
  sku text NOT NULL,
  nama text NOT NULL,
  harga_awal_lama bigint NOT NULL,
  harga_jual_lama bigint NOT NULL,
  harga_awal_baru bigint NOT NULL,
  diskon_baru bigint NOT NULL,
  harga_jual_baru bigint NOT NULL,
  naik_bp int NOT NULL,
  margin_bp_lama int NOT NULL,
  margin_bp_baru int NOT NULL,
  alasan text NOT NULL,
  pembanding jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL DEFAULT 'menunggu'
    CHECK (status IN ('menunggu', 'disetujui', 'ditolak', 'diterapkan', 'batal'))
);
CREATE INDEX IF NOT EXISTS proposals_run ON proposals (run_id, urutan);
CREATE INDEX IF NOT EXISTS proposals_menunggu ON proposals (session_id) WHERE status = 'menunggu';

-- Harga di toko simulasi. Versi terbaru yang berlaku, versi lama tetap tersimpan sebagai jejak.
CREATE TABLE IF NOT EXISTS sim_products (
  session_id uuid NOT NULL,
  sku text NOT NULL,
  versi int NOT NULL,
  harga_awal bigint NOT NULL,
  harga_jual bigint NOT NULL,
  proposal_id uuid NOT NULL UNIQUE REFERENCES proposals ON DELETE CASCADE,
  PRIMARY KEY (session_id, sku, versi),
  FOREIGN KEY (session_id, sku) REFERENCES products ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS action_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES sessions ON DELETE CASCADE,
  waktu timestamptz NOT NULL DEFAULT now(),
  sku text NOT NULL,
  nama text NOT NULL,
  status text NOT NULL,
  harga_awal_lama bigint NOT NULL,
  harga_jual_lama bigint NOT NULL,
  harga_awal_baru bigint NOT NULL,
  harga_jual_baru bigint NOT NULL,
  margin_bp_lama int NOT NULL,
  margin_bp_baru int NOT NULL
);
CREATE INDEX IF NOT EXISTS action_log_session ON action_log (session_id, id DESC);

-- Kunci berupa sidik sesi atau alamat IP. Sengaja tidak ikut terhapus bersama sesi supaya batasnya tidak bisa direset.
CREATE TABLE IF NOT EXISTS rate_limit (
  kunci bytea NOT NULL,
  jam timestamptz NOT NULL,
  jumlah int NOT NULL DEFAULT 1,
  PRIMARY KEY (kunci, jam)
);
