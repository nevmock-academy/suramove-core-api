// Jalankan: node prisma/seed_violation.js
// Mengisi tabel Violation dengan data DUMMY untuk menguji Beranda/laporan sebelum AI siap.
// Aman diulang: externalId dibuat deterministik dan skipDuplicates dipakai.
// Butuh tabel Cctv sudah terisi (node prisma/seed_cctv.js).
import prisma from "../src/libs/prisma.js";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

// Hari ini (WIB): 32 pelanggaran, top 5 jelas = AGAS 9, GLADAG 7, PURWOSARI 6, TIRTONADI 4, PASAR GEDE 3
const TODAY_COUNTS = {
    "AGAS": 9, "BUNDARAN GLADAG": 7, "PURWOSARI": 6, "TIRTONADI": 4,
    "PASAR GEDE": 3, "UNS": 2, "BALAIKOTA": 1,
};
// Sebaran 90 pelanggaran 30 hari ke belakang (untuk laporan harian/bulanan)
const PAST_WEIGHTS = {
    "AGAS": 25, "BUNDARAN GLADAG": 20, "PURWOSARI": 18, "TIRTONADI": 12,
    "PASAR GEDE": 10, "UNS": 6, "BALAIKOTA": 5, "MASJID AGUNG": 3,
};
const VEHICLE_WEIGHTS = { RODA_DUA: 60, RODA_EMPAT: 25, TRUK_BUS: 10, RODA_TIGA: 5 };

// PRNG deterministik supaya data sama tiap dijalankan
let s = 2711;
const rand = () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const weighted = (obj) => {
    const total = Object.values(obj).reduce((a, b) => a + b, 0);
    let r = rand() * total;
    for (const [k, w] of Object.entries(obj)) { if ((r -= w) < 0) return k; }
    return Object.keys(obj)[0];
};
const LETTERS = "ABCDEFGHJKLMNPRSTUWXYZ";
const plate = () =>
    `AD ${1000 + Math.floor(rand() * 9000)} ` +
    LETTERS[Math.floor(rand() * LETTERS.length)] + LETTERS[Math.floor(rand() * LETTERS.length)];

const now = new Date();
const w = new Date(now.getTime() + WIB_OFFSET_MS);
const startToday = new Date(Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate()) - WIB_OFFSET_MS);

const codes = [...new Set([...Object.keys(TODAY_COUNTS), ...Object.keys(PAST_WEIGHTS)])];
const cctvs = await prisma.cctv.findMany({ where: { code: { in: codes } }, select: { id: true, code: true } });
const idOf = Object.fromEntries(cctvs.map((c) => [c.code, c.id]));
const missing = codes.filter((c) => !idOf[c]);
if (missing.length) {
    console.error("CCTV belum ada di tabel Cctv:", missing.join(", "), "-> jalankan dulu node prisma/seed_cctv.js");
    process.exit(1);
}

const make = (code, tag, occurredAt) => {
    const externalId = `dummy-${tag}-${code.replace(/ /g, "_")}`;
    return {
        externalId,
        cctvId: idOf[code],
        type: "CONTRAFLOW",
        vehicleType: weighted(VEHICLE_WEIGHTS),
        plateNumber: plate(),
        description: "Kendaraan melawan arus (data dummy)",
        occurredAt,
        imageKey: `dummy/violations/${externalId}.jpg`, // path dummy, file gambar belum ada
        confidence: Number((0.8 + rand() * 0.19).toFixed(2)),
    };
};

const rows = [];
for (const [code, n] of Object.entries(TODAY_COUNTS)) {
    for (let i = 0; i < n; i++) {
        rows.push(make(code, `today-${i}`, new Date(startToday.getTime() + rand() * (now - startToday))));
    }
}
for (let k = 0; k < 90; k++) {
    const code = weighted(PAST_WEIGHTS);
    const dayOffset = 1 + Math.floor(rand() * 30);
    const t = new Date(startToday.getTime() - dayOffset * DAY_MS + 6 * 3600000 + rand() * 14 * 3600000); // 06:00-20:00 WIB
    rows.push(make(code, `d${dayOffset}-p${k}`, t));
}

const result = await prisma.violation.createMany({ data: rows, skipDuplicates: true });
console.log(`Seeded ${result.count} pelanggaran dummy (dari ${rows.length} data)`);
await prisma.$disconnect();
