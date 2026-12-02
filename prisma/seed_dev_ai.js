import prisma from "../src/libs/prisma.js";

if (process.env.NODE_ENV === "production") {
    console.log("Lewati: seeder ini khusus development");
    process.exit(0);
}

const devCamera = {
    code: "DEV-PAHLAWAN",
    streamUrl: "https://atcs-dishub.bandung.go.id:1990/Pahlawan/index.m3u8",
    type: "STREAM",
    streamType: "HLS",
    latitude: -6.9015,
    longitude: 107.632,
    owner: "Dishub Kota Bandung",
    status: "ON",
    aiEnabled: true,
};

try {
    await prisma.cctv.upsert({
        where: { code: devCamera.code },
        update: devCamera,
        create: devCamera,
    });
    console.log(`✔ ${devCamera.code} siap untuk uji AI`);
} catch (err) {
    console.error("Seeder gagal:", err);
    process.exitCode = 1;
} finally {
    await prisma.$disconnect();
}