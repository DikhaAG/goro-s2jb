-- Complete the UP3/ULP master data to the 7 UP3 and 46 ULP of UID S2JB, as listed in the
-- reference workbook (docs/GORO S2JB 2026 (Jawaban).xlsx, sheets "note" and "LAPORAN BULANAN").
-- Batch Migrasi rejects rows whose ULP is not in master data, so a missing ULP means missing rows
-- in Laporan Capaian. Idempotent: existing codes are kept, and the renames/moves only touch the
-- seeded codes.

INSERT INTO "UP3" ("id", "code", "name", "createdAt", "updatedAt") VALUES
  (gen_random_uuid()::text, 'UP3_PLG', 'UP3 PALEMBANG', NOW(), NOW()),
  (gen_random_uuid()::text, 'UP3_OI', 'UP3 OGAN ILIR', NOW(), NOW()),
  (gen_random_uuid()::text, 'UP3_LHT', 'UP3 LAHAT', NOW(), NOW()),
  (gen_random_uuid()::text, 'UP3_LLG', 'UP3 LUBUK LINGGAU', NOW(), NOW()),
  (gen_random_uuid()::text, 'UP3_JMB', 'UP3 JAMBI', NOW(), NOW()),
  (gen_random_uuid()::text, 'UP3_MBG', 'UP3 MUARA BUNGO', NOW(), NOW()),
  (gen_random_uuid()::text, 'UP3_BKL', 'UP3 BENGKULU', NOW(), NOW())
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "ULP" ("id", "code", "name", "up3Id", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, v.code, v.name, u."id", NOW(), NOW()
FROM (VALUES
  ('ULP_RIV', 'ULP RIVAI', 'UP3_PLG'),
  ('ULP_KTN', 'ULP KENTEN', 'UP3_PLG'),
  ('ULP_SKR', 'ULP SUKARAME', 'UP3_PLG'),
  ('ULP_AMP', 'ULP AMPERA', 'UP3_PLG'),
  ('ULP_SKY', 'ULP SEKAYU', 'UP3_PLG'),
  ('ULP_PKB', 'ULP PANGKALAN BALAI', 'UP3_PLG'),
  ('ULP_MRN', 'ULP MARIANA', 'UP3_PLG'),
  ('ULP_SLL', 'ULP SUNGAI LILIN', 'UP3_PLG'),
  ('ULP_IND', 'ULP INDERALAYA', 'UP3_OI'),
  ('ULP_TGM', 'ULP TUGU MULYO', 'UP3_OI'),
  ('ULP_KYA', 'ULP KAYU AGUNG', 'UP3_OI'),
  ('ULP_PBM', 'ULP PRABUMULIH', 'UP3_OI'),
  ('ULP_MRE', 'ULP MUARA ENIM', 'UP3_LHT'),
  ('ULP_LMB', 'ULP LEMBAYUNG', 'UP3_LHT'),
  ('ULP_PGA', 'ULP PAGAR ALAM', 'UP3_LHT'),
  ('ULP_BTR', 'ULP BATURAJA', 'UP3_LHT'),
  ('ULP_MTP', 'ULP MARTAPURA', 'UP3_LHT'),
  ('ULP_MRD', 'ULP MUARA DUA', 'UP3_LHT'),
  ('ULP_LLG', 'ULP LUBUK LINGGAU', 'UP3_LLG'),
  ('ULP_MBT', 'ULP MUARA BELITI', 'UP3_LLG'),
  ('ULP_PDP', 'ULP PENDOPO', 'UP3_LLG'),
  ('ULP_TBT', 'ULP TEBING TINGGI', 'UP3_LLG'),
  ('ULP_MRT', 'ULP MURA TARA', 'UP3_LLG'),
  ('ULP_TLP', 'ULP TELANAI PURA', 'UP3_JMB'),
  ('ULP_KTB', 'ULP KOTA BARU', 'UP3_JMB'),
  ('ULP_SBR', 'ULP SEBERANG KOTA', 'UP3_JMB'),
  ('ULP_MBL', 'ULP MUARA BULIAN', 'UP3_JMB'),
  ('ULP_KLT', 'ULP KUALA TUNGKAL', 'UP3_JMB'),
  ('ULP_SBK', 'ULP SABAK', 'UP3_JMB'),
  ('ULP_MBG', 'ULP MUARA BUNGO', 'UP3_MBG'),
  ('ULP_BNG', 'ULP BANGKO', 'UP3_MBG'),
  ('ULP_SRL', 'ULP SAROLANGUN', 'UP3_MBG'),
  ('ULP_MTB', 'ULP MUARA TEBO', 'UP3_MBG'),
  ('ULP_RBJ', 'ULP RIMBO BUJANG', 'UP3_MBG'),
  ('ULP_KST', 'ULP KERSIK TUO', 'UP3_MBG'),
  ('ULP_SPN', 'ULP SUNGAI PENUH', 'UP3_MBG'),
  ('ULP_TSG', 'ULP TELUK SEGARA', 'UP3_BKL'),
  ('ULP_TAS', 'ULP TAIS', 'UP3_BKL'),
  ('ULP_NSI', 'ULP NUSA INDAH', 'UP3_BKL'),
  ('ULP_CRP', 'ULP CURUP', 'UP3_BKL'),
  ('ULP_KPH', 'ULP KEPAHIANG', 'UP3_BKL'),
  ('ULP_MRA', 'ULP MUARA AMAN', 'UP3_BKL'),
  ('ULP_MNN', 'ULP MANNA', 'UP3_BKL'),
  ('ULP_AGM', 'ULP ARGA MAKMUR', 'UP3_BKL'),
  ('ULP_MKM', 'ULP MUKOMUKO', 'UP3_BKL'),
  ('ULP_BTH', 'ULP BINTUHAN', 'UP3_BKL')
) AS v(code, name, up3_code)
JOIN "UP3" u ON u."code" = v.up3_code
ON CONFLICT ("code") DO NOTHING;

-- The first seed spelled two ULPs differently from the reference workbook.
UPDATE "ULP" SET "name" = 'ULP INDERALAYA', "updatedAt" = NOW() WHERE "code" = 'ULP_IND' AND "name" = 'ULP INDRALAYA';
UPDATE "ULP" SET "name" = 'ULP TELANAI PURA', "updatedAt" = NOW() WHERE "code" = 'ULP_TLP' AND "name" = 'ULP TELANAIPURA';

-- The first seed filed four ULPs under the wrong UP3. Move the ULP, then the users and reviews
-- recorded against it, so every row keeps a consistent UP3/ULP pair.
UPDATE "ULP" l SET "up3Id" = u."id", "updatedAt" = NOW()
FROM "UP3" u
WHERE (l."code", u."code") IN (('ULP_MRE', 'UP3_LHT'), ('ULP_BNG', 'UP3_MBG'), ('ULP_SRL', 'UP3_MBG'), ('ULP_MTB', 'UP3_MBG'))
  AND l."up3Id" <> u."id";

UPDATE "User" usr SET "up3Id" = l."up3Id"
FROM "ULP" l
WHERE usr."ulpId" = l."id" AND l."code" IN ('ULP_MRE', 'ULP_BNG', 'ULP_SRL', 'ULP_MTB') AND usr."up3Id" IS DISTINCT FROM l."up3Id";

UPDATE "RatingReview" r SET "up3Id" = l."up3Id"
FROM "ULP" l
WHERE r."ulpId" = l."id" AND l."code" IN ('ULP_MRE', 'ULP_BNG', 'ULP_SRL', 'ULP_MTB') AND r."up3Id" <> l."up3Id";
