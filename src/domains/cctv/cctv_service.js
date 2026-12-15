import prisma from "../../libs/prisma.js";
import BaseError from "../../base_classes/base_error.js";
import { formatCctvName } from "../../utils/cctv_name.js";
import { todayRangeWib } from "../dashboard/dashboard_service.js";

const ALLOWED_PROTOCOLS = {
    RTSP: ["rtsp:", "rtsps:"],
    STREAM: ["http:", "https:"],
};

const ROAD_STATUS_LABEL = {
    LANCAR: "Lancar",
    NORMAL: "Normal",
    PADAT: "Padat",
    MACET: "Macet",
    UNKNOWN: "Belum ada data",
};

const ROAD_STATUS_COLOR = {
    LANCAR: "green",
    NORMAL: "green",
    PADAT: "red",
    MACET: "red",
    UNKNOWN: "gray",
};

const markerColor = (cctv) =>
    !cctv.isActive || cctv.status === "OFF" ? "gray" : ROAD_STATUS_COLOR[cctv.currentStatus] ?? "gray";

const serialize = (cctv) => ({
    ...cctv,
    name: formatCctvName(cctv.code),
    roadStatus: cctv.currentStatus,
    roadStatusLabel: ROAD_STATUS_LABEL[cctv.currentStatus],
    statusColor: markerColor(cctv),
});

const LIST_SELECT = { id: true, code: true };

const toListItem = (c) => ({
    id: c.id,
    code: c.code,
    name: formatCctvName(c.code),
});

const round1 = (n) => (n === null || n === undefined ? null : Math.round(n * 10) / 10);

function assertUrlMatchesType(type, url) {
    const { protocol } = new URL(url);

    if (!ALLOWED_PROTOCOLS[type].includes(protocol)) {
        throw BaseError.badRequest(
            `URL for type ${type} must start with ${ALLOWED_PROTOCOLS[type]
                .map((p) => `${p}//`)
                .join(" or ")}`
        );
    }
}

async function findOrFail(id) {
    const cctv = await prisma.cctv.findUnique({ where: { id } });

    if (!cctv) {
        throw BaseError.notFound("CCTV not found");
    }

    return cctv;
}

class CctvService {
    async list({ page, limit, status, type, owner, search, sort }) {
        const where = {
            ...(status && { status }),
            ...(type && { type }),
            ...(owner && { owner: { contains: owner, mode: "insensitive" } }),
            ...(search && { code: { contains: search, mode: "insensitive"} }),
        };

        const [total, rows] = await prisma.$transaction([
            prisma.cctv.count({ where }),
            prisma.cctv.findMany({
                where,
                select: LIST_SELECT,
                orderBy: { code: sort },
                skip: (page - 1) * limit,
                take: limit,
            }),
        ]);

        return {
            data: rows.map(toListItem),
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        };
    }

    async getById(id) {
        return serialize(await findOrFail(id));
    }

    async map() {
        const rows = await prisma.cctv.findMany({
            select: {
                id: true, code: true, latitude: true, longitude: true,
                status: true, isActive: true, currentStatus: true,
            },
            orderBy: { code: "asc" },
        });

        return rows.map((c) => ({
            id: c.id,
            code: c.code,
            name: formatCctvName(c.code),
            latitude: c.latitude,
            longitude: c.longitude,
            status: c.status,
            isActive: c.isActive,
            roadStatus: c.currentStatus,
            roadStatusLabel: ROAD_STATUS_LABEL[c.currentStatus],
            statusColor: markerColor(c),
        }));
    }

    async stream(id) {
        const cctv = await findOrFail(id);
        const base = { cctvId: cctv.id, code: cctv.code, name: formatCctvName(cctv.code) };
        
        let unavailable = null;
        if (!cctv.isActive) unavailable = ["CCTV_INACTIVE", "CCTV tidak aktif"];
        else if (cctv.status === "OFF") unavailable = ["CCTV_OFFLINE", "CCTV sedang offline"];
        else if (!cctv.streamUrl) unavailable = ["STREAM_UNAVAILABLE", "Siaran langsung belum tersedia"];

        if (unavailable) {
            return {
                ...base, available: false, reason: unavailable[0], message: unavailable[1],
                streamUrl: null, type: cctv.type, streamType: null,
            };
        }

        return {
            ...base, available: true, reason: null, message: null,
            streamUrl: cctv.streamUrl, type: cctv.type, streamType: cctv.streamType,
        }
    }


    async detail(id) {
        const cctv = await findOrFail(id);
        const { start, end } = todayRangeWib();

        const latest = await prisma.trafficCount.findFirst({
            where: { cctvId: id},
            orderBy: { bucketStart: "desc" },
            select: { bucketStart: true },
        });

        const [speed, totals] = await Promise.all([
            latest
                ? prisma.trafficCount.aggregate({
                    where: { cctvId: id, bucketStart: latest.bucketStart, avgSpeedKmh: { not: null } },
                    _avg: { avgSpeedKmh: true},
                })
                : null,
            prisma.trafficCount.groupBy({
                by: ["vehicleType"],
                where: { cctvId: id, bucketStart: { gte: start, lt: end } },
                _sum: { count: true },
            }),
        ]);

        const countOf = new Map(totals.map((r) => [r.vehicleType, r._sum.count ?? 0 ]));
        const vehicles = {
            rodaDua: countOf.get("RODA_DUA") ?? 0,
            rodaTiga: countOf.get("RODA_TIGA") ?? 0,
            rodaEmpat: countOf.get("RODA_EMPAT") ?? 0,
            trukBus: countOf.get("TRUK_BUS") ?? 0,
        };

        return {
            cctvId: cctv.id,
            code: cctv.code,
            name: formatCctvName(cctv.code),
            owner: cctv.owner,              
            status: cctv.status,            
            isActive: cctv.isActive,        
            latitude: cctv.latitude,        
            longitude: cctv.longitude,  
            roadStatus: cctv.currentStatus,
            roadStatusLabel: ROAD_STATUS_LABEL[cctv.currentStatus],
            statusUpdatedAt: cctv.statusUpdatedAt,
            avgSpeedKmh: round1(speed?._avg.avgSpeedKmh ?? null),
            speedAsOf: latest?.bucketStart ?? null,
            totalVehicles: vehicles.rodaDua + vehicles.rodaTiga + vehicles.rodaEmpat + vehicles.trukBus,
            vehicles, 
        };
    }

    async create(data) {
        const { code, streamUrl, type, latitude, longitude, owner, status } = data;

        assertUrlMatchesType(type, streamUrl);

        const cctv = await prisma.cctv.create({
            data: {
                code: code.trim(),
                streamUrl: streamUrl.trim(),
                type,
                latitude,
                longitude,
                owner: owner.trim(),
                status: status ?? "OFF",
            },
        });

        return serialize(cctv);
    }

    async update(id, data) {
        const existing = await findOrFail(id);

        const nextType = data.type ?? existing.type;
        const nextUrl = data.streamUrl ?? existing.streamUrl;

        if (data.streamUrl !== undefined || data.type !== undefined) {
            assertUrlMatchesType(nextType, nextUrl);
        }

        const cctv = await prisma.cctv.update({
            where: { id },
            data: {
                ...(data.code !== undefined && { code: data.code.trim() }),
                ...(data.streamUrl !== undefined && { streamUrl: data.streamUrl.trim() }),
                ...(data.type !== undefined && { type: data.type }),
                ...(data.latitude !== undefined && { latitude: data.latitude }),
                ...(data.longitude !== undefined && { longitude: data.longitude }),
                ...(data.owner !== undefined && { owner: data.owner.trim() }),
                ...(data.status !== undefined && { status: data.status }),
            },
        });

        return serialize(cctv);
    }

    async remove(id) {
        await findOrFail(id);
        await prisma.cctv.delete({ where: { id } });

        return { id };
    }

}

export default new CctvService();
