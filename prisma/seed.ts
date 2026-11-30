import { PrismaClient, Role, ValidationStatus } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import bcrypt from 'bcryptjs';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/goro_s2jb?schema=public',
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

async function main() {
  console.log('🌱 Memeriksa status basis data GORO S2JB...');

  // Periksa apakah database sudah memiliki pengguna
  const userCount = await prisma.user.count().catch(() => 0);
  const forceSeed = process.env.FORCE_SEED === 'true';

  if (userCount > 0 && !forceSeed) {
    console.log(`ℹ️ Basis data sudah memiliki ${userCount} pengguna aktif. Seeding awal otomatis dilewati demi keamanan data.`);
    return;
  }

  console.log('🌱 Memulai proses seeding data master GORO S2JB...');

  // 1. Bersihkan data lama jika fresh database atau FORCE_SEED=true
  await prisma.ratingReview.deleteMany();
  await prisma.targetCalendarEntry.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.verification.deleteMany();
  await prisma.user.deleteMany();
  await prisma.uLP.deleteMany();
  await prisma.uP3.deleteMany();
  await prisma.appVersion.deleteMany();

  // 2. Seed UP3 & ULP (Unit Pelaksana Pelayanan Pelanggan)
  // The 7 UP3 and 46 ULP of UID S2JB, as listed in docs/GORO S2JB 2026 (Jawaban).xlsx (sheets note and LAPORAN BULANAN).
  const up3Data = [
    {
      code: 'UP3_PLG',
      name: 'UP3 PALEMBANG',
      ulps: [
        { code: 'ULP_RIV', name: 'ULP RIVAI' },
        { code: 'ULP_KTN', name: 'ULP KENTEN' },
        { code: 'ULP_SKR', name: 'ULP SUKARAME' },
        { code: 'ULP_AMP', name: 'ULP AMPERA' },
        { code: 'ULP_SKY', name: 'ULP SEKAYU' },
        { code: 'ULP_PKB', name: 'ULP PANGKALAN BALAI' },
        { code: 'ULP_MRN', name: 'ULP MARIANA' },
        { code: 'ULP_SLL', name: 'ULP SUNGAI LILIN' },
      ],
    },
    {
      code: 'UP3_OI',
      name: 'UP3 OGAN ILIR',
      ulps: [
        { code: 'ULP_IND', name: 'ULP INDERALAYA' },
        { code: 'ULP_TGM', name: 'ULP TUGU MULYO' },
        { code: 'ULP_KYA', name: 'ULP KAYU AGUNG' },
        { code: 'ULP_PBM', name: 'ULP PRABUMULIH' },
      ],
    },
    {
      code: 'UP3_LHT',
      name: 'UP3 LAHAT',
      ulps: [
        { code: 'ULP_MRE', name: 'ULP MUARA ENIM' },
        { code: 'ULP_LMB', name: 'ULP LEMBAYUNG' },
        { code: 'ULP_PGA', name: 'ULP PAGAR ALAM' },
        { code: 'ULP_BTR', name: 'ULP BATURAJA' },
        { code: 'ULP_MTP', name: 'ULP MARTAPURA' },
        { code: 'ULP_MRD', name: 'ULP MUARA DUA' },
      ],
    },
    {
      code: 'UP3_LLG',
      name: 'UP3 LUBUK LINGGAU',
      ulps: [
        { code: 'ULP_LLG', name: 'ULP LUBUK LINGGAU' },
        { code: 'ULP_MBT', name: 'ULP MUARA BELITI' },
        { code: 'ULP_PDP', name: 'ULP PENDOPO' },
        { code: 'ULP_TBT', name: 'ULP TEBING TINGGI' },
        { code: 'ULP_MRT', name: 'ULP MURA TARA' },
      ],
    },
    {
      code: 'UP3_JMB',
      name: 'UP3 JAMBI',
      ulps: [
        { code: 'ULP_TLP', name: 'ULP TELANAI PURA' },
        { code: 'ULP_KTB', name: 'ULP KOTA BARU' },
        { code: 'ULP_SBR', name: 'ULP SEBERANG KOTA' },
        { code: 'ULP_MBL', name: 'ULP MUARA BULIAN' },
        { code: 'ULP_KLT', name: 'ULP KUALA TUNGKAL' },
        { code: 'ULP_SBK', name: 'ULP SABAK' },
      ],
    },
    {
      code: 'UP3_MBG',
      name: 'UP3 MUARA BUNGO',
      ulps: [
        { code: 'ULP_MBG', name: 'ULP MUARA BUNGO' },
        { code: 'ULP_BNG', name: 'ULP BANGKO' },
        { code: 'ULP_SRL', name: 'ULP SAROLANGUN' },
        { code: 'ULP_MTB', name: 'ULP MUARA TEBO' },
        { code: 'ULP_RBJ', name: 'ULP RIMBO BUJANG' },
        { code: 'ULP_KST', name: 'ULP KERSIK TUO' },
        { code: 'ULP_SPN', name: 'ULP SUNGAI PENUH' },
      ],
    },
    {
      code: 'UP3_BKL',
      name: 'UP3 BENGKULU',
      ulps: [
        { code: 'ULP_TSG', name: 'ULP TELUK SEGARA' },
        { code: 'ULP_TAS', name: 'ULP TAIS' },
        { code: 'ULP_NSI', name: 'ULP NUSA INDAH' },
        { code: 'ULP_CRP', name: 'ULP CURUP' },
        { code: 'ULP_KPH', name: 'ULP KEPAHIANG' },
        { code: 'ULP_MRA', name: 'ULP MUARA AMAN' },
        { code: 'ULP_MNN', name: 'ULP MANNA' },
        { code: 'ULP_AGM', name: 'ULP ARGA MAKMUR' },
        { code: 'ULP_MKM', name: 'ULP MUKOMUKO' },
        { code: 'ULP_BTH', name: 'ULP BINTUHAN' },
      ],
    },
  ];

  const createdUlps: Record<string, string> = {};
  const createdUp3s: Record<string, string> = {};

  for (const up3 of up3Data) {
    const createdUp3 = await prisma.uP3.create({
      data: {
        code: up3.code,
        name: up3.name,
      },
    });
    createdUp3s[up3.code] = createdUp3.id;

    for (const ulp of up3.ulps) {
      const createdUlp = await prisma.uLP.create({
        data: {
          code: ulp.code,
          name: ulp.name,
          up3Id: createdUp3.id,
        },
      });
      createdUlps[ulp.code] = createdUlp.id;
    }
  }
  console.log(`✅ Berhasil membuat ${up3Data.length} UP3 dan ${Object.keys(createdUlps).length} ULP.`);

  // 3. Seed App Versions (Versi PLN Mobile)
  const versions = ['V5.2.79', 'V5.2.75', 'V5.2.71', 'V5.2.70', 'V5.2.68', 'V5.2.66'];
  const createdVersions: Record<string, string> = {};
  for (const v of versions) {
    const createdVer = await prisma.appVersion.create({
      data: {
        version: v,
        isActive: true,
      },
    });
    createdVersions[v] = createdVer.id;
  }
  console.log(`✅ Berhasil membuat ${versions.length} versi aplikasi PLN Mobile.`);

  // 4. Seed Kalender Target (ADR-0002): current and next month, weekday 50 / weekend 20.
  // Managers then adjust holidays from the target modal.
  const wibToday = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const calendarEntries: { date: Date; dailyTarget: number }[] = [];
  for (let offset = 0; offset < 2; offset++) {
    const first = new Date(Date.UTC(wibToday.getUTCFullYear(), wibToday.getUTCMonth() + offset, 1));
    const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    for (let d = 1; d <= days; d++) {
      const date = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), d));
      const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6;
      calendarEntries.push({ date, dailyTarget: weekend ? 20 : 50 });
    }
  }
  await prisma.targetCalendarEntry.createMany({ data: calendarEntries });
  console.log(`✅ Berhasil mengisi Kalender Target untuk ${calendarEntries.length} tanggal.`);

  // 5. Seed Users untuk 3 Role RBAC + Super Admin
  const defaultPassword = hashPassword('password123');

  const usersToSeed = [
    {
      username: 'petugas_rivai',
      name: 'Ahmad Surveyor Lapangan',
      email: 'petugas_rivai@goro.pln.co.id',
      displayUsername: 'petugas_rivai',
      role: Role.PETUGAS_LAPANGAN,
      up3Id: createdUp3s['UP3_PLG'],
      ulpId: createdUlps['ULP_RIV'],
    },
    {
      username: 'pegawai_operator',
      name: 'Budi Operator Triase',
      email: 'pegawai_operator@goro.pln.co.id',
      displayUsername: 'pegawai_operator',
      role: Role.PEGAWAI,
      up3Id: createdUp3s['UP3_PLG'],
    },
    {
      username: 'manager_s2jb',
      name: 'Ir. Hendra Manager UID S2JB',
      email: 'manager_s2jb@goro.pln.co.id',
      displayUsername: 'manager_s2jb',
      role: Role.MANAGER,
    },
    {
      username: 'superadmin',
      name: 'Super Administrator GORO',
      email: 'superadmin@goro.pln.co.id',
      displayUsername: 'superadmin',
      role: Role.SUPER_ADMIN,
    },
  ];

  for (const u of usersToSeed) {
    const createdUser = await prisma.user.create({ data: u });
    await prisma.account.create({
      data: {
        id: `acc_${createdUser.id}`,
        userId: createdUser.id,
        accountId: createdUser.id,
        providerId: 'credential',
        password: defaultPassword,
      },
    });
  }

  console.log(`✅ Berhasil membuat 4 akun pengguna (Petugas Lapangan, Pegawai, Manager, Super Admin) dengan Better Auth credentials.`);
  console.log('🎉 Seeding selesai dengan sukses!');
}

main()
  .catch((e) => {
    console.error('❌ Terjadi kesalahan saat seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
