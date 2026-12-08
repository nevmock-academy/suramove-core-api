import prisma from "../src/libs/prisma.js";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const PROFILE = {
    "AGAS":              { volume: 520, speed: 11 },
    "TIRTONADI":         { volume: 400, speed: 12 },
    "BUNDARAN GLADAG":   { volume: 480, speed: 21 },
    "PURWOSARI":         { volume: 450, speed: 25 },
    "FLYOVER PURWOSARI": { volume: 350, speed: 38 },
    "PASAR GEDE":        { volume: 300, speed: 38 },
    "BALAIKOTA":         { volume: 220, speed: 40 },
    "UNS":               { volume: 260, speed: 42 },
    "MASJID AGUNG":      { volume: 200, speed: 44 },
};
const HOUR_FACTOR = { 5: 0.3, 6: 0.6, 7: 1.0, 8: 0.9, 9: 0.7, 10: 0.6, 11: 0.6, 12: 0.7, 13: 0.6,
                      14: 0.6, 15: 0.8, 16: 1.0, 17: 1.0, 18: 0.8, 19: 0.6, 20: 0.5, 21: 0.4, 22: 0.3 };
const TYPES = [
    { type: "RODA_DUA",   share: 0.62, speedX: 1.05 },
    { type: "RODA_EMPAT", share: 0.27, speedX: 1.0 },
    { type: "TRUK_BUS",   share: 0.08, speedX: 0.85 },
    { type: "RODA_TIGA",  share: 0.03, speedX: 0.9 },
];

let s = 2611;
const rand = () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const cctvs = await prisma.cctv.findMany({ where: { code: { in: Object.keys(PROFILE) } }, select: { id: true, code: true } });
const missing = Object.keys(PROFILE).filter((c) => !cctvs.some((x) => x.code === c));
if (missing.length) {
    console.error("CCTV belum ada di tabel Cctv:", missing.join(", "), "-> jalankan dulu node prisma/seed_cctv.js");
    process.exit(1);
}

const now = new Date();
const w = new Date(now.getTime() + WIB_OFFSET_MS);
const startToday = Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate()) - WIB_OFFSET_MS; // 00:00 WIB hari ini
const firstDay = Date.UTC(2026, 9, 1) - WIB_OFFSET_MS;                                             // 1 Okt 2026 00:00 WIB

const rows = [];
for (let day = firstDay; day <= startToday; day += DAY_MS) {
    for (const [hour, factor] of Object.entries(HOUR_FACTOR)) {
        const bucketStart = new Date(day + Number(hour) * 3600000);
        if (bucketStart > now) continue;

        for (const c of cctvs) {
            const p = PROFILE[c.code];
            for (const t of TYPES) {
                rows.push({
                    cctvId: c.id,
                    bucketStart,
                    bucketMinutes: 60,
                    vehicleType: t.type,
                    count: Math.max(0, Math.round(p.volume * factor * t.share * (0.85 + rand() * 0.3))),
                    avgSpeedKmh: Number((p.speed * t.speedX * (1.05 - 0.15 * factor) * (0.92 + rand() * 0.16)).toFixed(1)),
                });
            }
        }
    }
}

let inserted = 0;
for (let i = 0; i < rows.length; i += 5000) {
    const r = await prisma.trafficCount.createMany({ data: rows.slice(i, i + 5000), skipDuplicates: true });
    inserted += r.count;
}

console.log(`Seeded ${inserted} baris TrafficCount (dari ${rows.length} data)`);
await prisma.$disconnect();
