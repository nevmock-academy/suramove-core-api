import prisma from "../src/libs/prisma.js";

const now = new Date();

const STATUS_BY_CODE = {
    "AGAS": "MACET",
    "TIRTONADI": "MACET",   
    "BUNDARAN GLADAG": "PADAT",
    "PURWOSARI": "PADAT",
    "FLYOVER PURWOSARI": "NORMAL",
    "PASAR GEDE": "NORMAL",
}

await prisma.cctv.updateMany({ data: { currentStatus: "LANCAR", statusUpdatedAt: now } });

for (const [code, status] of Object.entries(STATUS_BY_CODE)) {
    const r = await prisma.cctv.updateMany({ where: { code }, data: { currentStatus: status, statusUpdatedAt: now } });
    if (r.count === 0) console.warn(`CCTV "${code}" tidak ditemukan, dilewati`);
}

console.log("Status jalan terisi: 2 MACET, 2 PADAT, 2 NORMAL, sisanya LANCAR");
await prisma.$disconnect();