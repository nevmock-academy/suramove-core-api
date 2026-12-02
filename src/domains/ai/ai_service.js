import { Prisma } from "@prisma/client";
import prisma from "../../libs/prisma.js";
import BaseError from "../../base_classes/base_error.js";
import { saveFile } from "../../libs/storage.js";
import { trafficCountItemSchema } from "./ai_schema.js";

function checkBucketStart(date, minutes) {
    if (Number.isNaN(date.getTime())) {
        return "bucketStart bukan tanggal yang valid";
    }
    if (date.getUTCSeconds() !== 0 || date.getUTCMilliseconds() !== 0 || date.getUTCMinutes() % minutes !== 0) {
        return `bucketStart harus kelipatan ${minutes} menit`;
    }
    return null;
}

function isJpeg(buffer) {
    return buffer?.length > 2 && buffer[0] === 0xff && buffer[1] === 0xd8;
}

function buildImageKey(externalId, occurredAt) {
    const date = occurredAt.toISOString().slice(0, 10).replaceAll("-", "/");
    const safeName = externalId.replace(/[^A-Za-z0-9_-]/g, "_");
    return `violations/${date}/${safeName}.jpg`;
}

class AiService {
    async listCctvs({ aiEnabled }) {
        return prisma.cctv.findMany({
            where: { aiEnabled, isActive: true },
            orderBy: { code: "asc" },
            select: { id: true, code: true, streamUrl: true, streamType: true, aiConfig: true },
        });
    }

    async ingestTrafficCounts(items) {
        const codes = [...new Set(items.map((item) => item?.cctvCode).filter(Boolean))];
        const cctvs = await prisma.cctv.findMany({
            where: { code: { in: codes } },
            select: { id: true, code: true },
        });
        const idByCode = new Map(cctvs.map((cctv) => [cctv.code, cctv.id]));

        const rejected = [];
        const rows = [];

        items.forEach((raw, index) => {
            const { error, value } = trafficCountItemSchema.validate(raw, { convert: true });
            if (error) {
                rejected.push({ index, reason: error.message });
                return;
            }

            const cctvId = idByCode.get(value.cctvCode);
            if (!cctvId) {
                rejected.push({ index, reason: "cctvCode tidak dikenal" });
                return;
            }

            const bucketStart = new Date(value.bucketStart);
            const bucketError = checkBucketStart(bucketStart, value.bucketMinutes);
            if (bucketError) {
                rejected.push({ index, reason: bucketError });
                return;
            }

            rows.push({ ...value, cctvId, bucketStart });
        });

        if (rows.length > 0) {
            const now = new Date();
            const cctvIds = [...new Set(rows.map((row) => row.cctvId))];

            await prisma.$transaction([
                ...rows.map((row) =>
                    prisma.trafficCount.upsert({
                        where: {
                            cctvId_bucketStart_vehicleType: {
                                cctvId: row.cctvId,
                                bucketStart: row.bucketStart,
                                vehicleType: row.vehicleType,
                            },
                        },
                        update: {
                            count: row.count,
                            avgSpeedKmh: row.avgSpeedKmh ?? null,
                            bucketMinutes: row.bucketMinutes,
                        },
                        create: {
                            cctvId: row.cctvId,
                            bucketStart: row.bucketStart,
                            bucketMinutes: row.bucketMinutes,
                            vehicleType: row.vehicleType,
                            count: row.count,
                            avgSpeedKmh: row.avgSpeedKmh ?? null,
                        },
                    })
                ),
                prisma.cctv.updateMany({
                    where: { id: { in: cctvIds } },
                    data: { lastHeartbeatAt: now },
                }),
            ]);
        }

        return { accepted: rows.length, rejected };
    }

    async heartbeat({ cctvCodes }) {
        const { count } = await prisma.cctv.updateMany({
            where: { code: { in: [...new Set(cctvCodes)] } },
            data: { lastHeartbeatAt: new Date() },
        });

        return { updated: count };
    }

    async ingestViolation(meta, file) {
        const existing = await prisma.violation.findUnique({
            where: { externalId: meta.externalId },
            select: { id: true },
        });
        if (existing) {
            return { duplicate: true, id: existing.id };
        }

        if (!file || !isJpeg(file.buffer)) {
            throw BaseError.badRequest("Field image wajib berupa file JPEG");
        }
        const cctv = await prisma.cctv.findUnique({
            where: { code: meta.cctvCode },
            select: { id: true },
        });
        if (!cctv) {
            throw BaseError.badRequest("cctvCode tidak dikenal");
        }

        const occurredAt = new Date(meta.occurredAt);
        const imageKey = buildImageKey(meta.externalId, occurredAt);
        await saveFile(imageKey, file.buffer);

        try {
            const violation = await prisma.violation.create({
                data: {
                    externalId: meta.externalId,
                    cctvId: cctv.id,
                    type: meta.type,
                    vehicleType: meta.vehicleType,
                    plateNumber: meta.plateNumber || null,
                    description: meta.description || null,
                    occurredAt,
                    imageKey,
                    confidence: meta.confidence ?? null,
                },
                select: { id: true },
            });
            return { duplicate: false, id: violation.id };
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
                return { duplicate: true };
            }
            throw error;
        }
    }
}

export default new AiService();