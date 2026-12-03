// Jalankan setelah node prisma/seed_cctv.js
import prisma from "../src/libs/prisma.js";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { saveFile } from "../src/libs/storage.js";

const SINGKATAN = new Set(["PGS", "UNS", "DPRD", "SMP", "SPBU"]);

function toCctvName(code) {
    const title = code
        .split(" ")
        .map((word) =>
            SINGKATAN.has(word)
                ? word
                : word[0] + word.slice(1).toLowerCase()
        )
        .join(" ");

    return `CCTV ${title}`;
}

function rng(seed) {
    let s = seed;
    return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

const rand = rng(2026);
const pick = (items) => items[Math.floor(rand() * items.length)];

const MOCK_IMAGES = [
    "violations/mock-1.jpg",
    "violations/mock-2.jpg",
    "violations/mock-3.jpg",
    "violations/mock-4.jpg",
];
const MOCK_IMAGE_SOURCE_DIR = path.resolve(
    process.cwd(),
    "src",
    "domains",
    "contraflow",
    "mockimgcontraflow"
);

async function copyMockImagesToStorage() {
    for (const imageKey of MOCK_IMAGES) {
        const fileName = path.basename(imageKey);
        const sourcePath = path.join(MOCK_IMAGE_SOURCE_DIR, fileName);
        const imageBuffer = await readFile(sourcePath);

        await saveFile(imageKey, imageBuffer);
    }
}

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
    await copyMockImagesToStorage();
    const dbCctvs = await prisma.cctv.findMany({
        select: { id: true, code: true },
    });

    if (dbCctvs.length === 0) {
        throw new Error("Tabel CCTV kosong. Jalankan node prisma/seed_cctv.js dulu.");
    }

    // Urutan ini meniru cctvList yang diurutkan berdasarkan nama di mock.
    const cctvs = dbCctvs
        .map((cctv) => ({ ...cctv, nama: toCctvName(cctv.code) }))
        .sort((a, b) => a.nama.localeCompare(b.nama, "id"));

    const rows = [];
    let id = 1;

    for (const cctv of cctvs) {
        if (KOSONG.has(cctv.nama)) continue;

        const jumlah = JUMLAH[cctv.nama] ?? 3 + Math.floor(rand() * 10);

        for (let i = 0; i < jumlah; i++) {
            const bulan = 1 + Math.floor(rand() * 3);
            const hari = 1 + Math.floor(rand() * 28);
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
        // Bersihkan record dari seed ini dan seed dummy lama, bukan pelanggaran lainnya.
        const deleted = await tx.violation.deleteMany({
            where: {
                OR: [
                    { externalId: { startsWith: "dummy-" } },
                    { externalId: { startsWith: "mock-event-" } },
                ],
            },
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