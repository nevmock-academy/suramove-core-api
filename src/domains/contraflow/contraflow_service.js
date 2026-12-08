import BaseError from "../../base_classes/base_error.js";
import prisma from "../../libs/prisma.js";

const SINGKATAN = ["PGS", "UNS", "DPRD", "SMP", "SPBU"];

function toCctvName(code) {
    const title = code
        .split(" ")
        .map((word) =>
            SINGKATAN.includes(word)
                ? word
                : word[0] + word.slice(1).toLowerCase()
        )
        .join(" ");

    return `CCTV ${title}`;
}

function toCctvCode(cctvName) {
    return cctvName
        .trim()
        .replace(/^CCTV\s+/i, "")
        .toLocaleUpperCase("id");
}

async function findCctvByName(cctvName) {
    const code = toCctvCode(cctvName);
    const cctv = await prisma.cctv.findUnique({
        where: { code },
    });

    if (!cctv) {
        throw BaseError.notFound("CCTV not found");
    }

    return cctv;
}

function toResponse(violation) {
    return {
        id: violation.id,
        cctvId: violation.cctvId,
        cctv: toCctvName(violation.cctv.code),
        screenshotUrl: `/api/v1/contraflow/violations/${encodeURIComponent(violation.id)}/image`,
        waktu: violation.occurredAt.toISOString().slice(11, 19),
        tanggal: violation.occurredAt.toISOString().slice(0, 10),
        platNomor: violation.plateNumber,
        sebab: violation.description,
    };
}

function getDailyDateRange(startDate, endDate) {
    const start = new Date(`${startDate}T00:00:00+07:00`);
    const endExclusive = new Date(`${endDate}T00:00:00+07:00`);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

    return { gte: start, lt: endExclusive };
}

function getMonthlyDateRange(month, year) {
    return {
        gte: new Date(Date.UTC(year, month - 1, 1)),
        lt: new Date(Date.UTC(year, month, 1)),
    };
}

function validateDateRange(startDate, endDate) {
    if (startDate > endDate) {
        throw BaseError.badRequest(
            "startDate must be on or before endDate"
        );
    }
}

async function getPaginatedViolations({ where, page, limit }) {
    const [total, violations] = await Promise.all([
        prisma.violation.count({ where }),
        prisma.violation.findMany({
            where,
            include: {
                cctv: {
                    select: { code: true },
                },
            },
            orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
            skip: (page - 1) * limit,
            take: limit,
        }),
    ]);

    return {
        data: violations.map(toResponse),
        pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        },
    };
}

class ContraflowService {
    async listCctv(search = "") {
        const keyword = search.toLocaleLowerCase("id");
        const cctvs = await prisma.cctv.findMany({
            select: { id: true, code: true },
        });

        return cctvs
            .map(({ id, code }) => ({
                id,
                nama: toCctvName(code),
            }))
            .filter((cctv) =>
                cctv.nama.toLocaleLowerCase("id").includes(keyword)
            )
            .sort((a, b) =>
                a.nama.localeCompare(b.nama, "id", { sensitivity: "base" })
            );
    }

    async image({ page, limit }) {
        return getPaginatedViolations({
            where: {},
            page,
            limit,
        });
    }

    async getImageKey(id) {
        const violation = await prisma.violation.findUnique({
            where: { id },
            select: { imageKey: true },
        });

        if (!violation) {
            throw BaseError.notFound("Violation not found");
        }

        return violation.imageKey;
    }

    async listDailyViolations({
        cctvName,
        startDate,
        endDate,
        page,
        limit,
    }) {
        validateDateRange(startDate, endDate);
        const cctv = await findCctvByName(cctvName);

        return getPaginatedViolations({
            where: {
                cctvId: cctv.id,
                occurredAt: getDailyDateRange(startDate, endDate),
            },
            page,
            limit,
        });
    }

    async listMonthlyViolations({
        cctvName,
        month,
        year,
        page,
        limit,
    }) {
        const cctv = await findCctvByName(cctvName);

        return getPaginatedViolations({
            where: {
                cctvId: cctv.id,
                occurredAt: getMonthlyDateRange(month, year),
            },
            page,
            limit,
        });
    }

    async exportDailyViolations({ cctvName, startDate, endDate }) {
        validateDateRange(startDate, endDate);
        const cctv = await findCctvByName(cctvName);

        return prisma.violation.findMany({
            where: {
                cctvId: cctv.id,
                occurredAt: getDailyDateRange(startDate, endDate),
            },
            orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
        });
    }

    async exportMonthlyViolations({ cctvName, month, year }) {
        const cctv = await findCctvByName(cctvName);

        return prisma.violation.findMany({
            where: {
                cctvId: cctv.id,
                occurredAt: getMonthlyDateRange(month, year),
            },
            orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
        });
    }
}

export default new ContraflowService();