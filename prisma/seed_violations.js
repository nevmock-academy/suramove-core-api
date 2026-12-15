import prisma from "../src/libs/prisma.js";
import { formatCctvName } from "../src/utils/cctv_name.js";
 
function rng(seed) {
    let s = seed;
    return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}
 
const rand = rng(2026);
const pick = (items) => items[Math.floor(rand() * items.length)];
 
const MOCK_IMAGES = [
    "dummy/violations/dummy_0.jpg",
    "dummy/violations/dummy_1.jpg",
    "dummy/violations/dummy_2.jpg",
    "dummy/violations/dummy_3.jpg",
];
 
const SEBAB = [
    "Melawan arus",
    "Tidak memakai helm",
    "Membawa penumpang berlebih",
    "Tidak menggunakan seatbelt",
    "Melebihi batas kecepatan",
];
 
const VEHICLE_TYPES = ["RODA_DUA", "RODA_TIGA", "RODA_EMPAT", "TRUK_BUS"];
const HURUF = "ABCDEFGHJKLMNPRSTUWXYZ";
const JUMLAH = {
    "CCTV Agas": 41,
    "CCTV Bundaran Gladag": 60,
    "CCTV Purwosari": 33,
};
const KOSONG = new Set(["CCTV Widuran", "CCTV Ursulin", "CCTV Timuran"]);
 
function plat() {
    return (
        `AD ${1000 + Math.floor(rand() * 9000)} ` +
        pick(HURUF) +
        pick(HURUF)
    );
}
 
try {
    const dbCctvs = await prisma.cctv.findMany({
        select: { id: true, code: true },
    });
 
    if (dbCctvs.length === 0) {
        throw new Error("Tabel CCTV kosong. Jalankan node prisma/seed_cctv.js dulu.");
    }
 
    // Urutan ini meniru cctvList yang diurutkan berdasarkan nama di mock.
    const cctvs = dbCctvs
        .map((cctv) => ({ ...cctv, nama: formatCctvName(cctv.code) }))
        .sort((a, b) => a.nama.localeCompare(b.nama, "id"));
 
    const rows = [];
    let id = 1;
 
    for (const cctv of cctvs) {
        if (KOSONG.has(cctv.nama)) continue;
 
        const jumlah = JUMLAH[cctv.nama] ?? 3 + Math.floor(rand() * 10);
 
        for (let i = 0; i < jumlah; i++) {
            const bulan = 12;
            const hari = 1 + Math.floor(rand() * 31);
            const jam = Math.floor(rand() * 24);
            const menit = Math.floor(rand() * 60);
            const detik = Math.floor(rand() * 60);

            const occurredAt = new Date(
                Date.UTC(2026, bulan - 1, hari, jam, menit, detik)
            );
 
            rows.push({
                id: `mock-violation-${id}`,
                externalId: `mock-event-${id}`,
                cctvId: cctv.id,
                type: "CONTRAFLOW",
                vehicleType: pick(VEHICLE_TYPES),
                plateNumber: plat(),
                description: pick(SEBAB),
                occurredAt,
                imageKey: MOCK_IMAGES[(id - 1) % MOCK_IMAGES.length],
                confidence: Number((0.7 + rand() * 0.3).toFixed(2)),
                createdAt: new Date(occurredAt),
            });
 
            id++;
        }
    }
 
    rows.sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
 
    const result = await prisma.$transaction(async (tx) => {
        // Bersihkan hanya record milik seed ini (mock-event-).
        // Data dummy Beranda (dummy-...) dan data dari AI tidak ikut terhapus.
        const deleted = await tx.violation.deleteMany({
            where: { externalId: { startsWith: "mock-event-" } },
        });
 
        const created = await tx.violation.createMany({ data: rows });
 
        return { deleted: deleted.count, created: created.count };
    });
 
    console.log(
        `Dihapus ${result.deleted} record seed lama; dibuat ${result.created}/${rows.length} record.`
    );
} finally {
    await prisma.$disconnect();
}