import BaseError from "../../base_classes/base_error.js";
import prisma from "../../libs/prisma.js";
import { formatCctvName } from "../../utils/cctv_name.js";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const MONTH_NAMES = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

const SPEED_LANCAR_MIN = 30;
const SPEED_PADAT_MIN = 15;

const ROAD_STATUS_LABEL = {
    "LANCAR": "Lancar",
    "PADAT": "Padat",
    "MACET": "Macet"
};

export function roadStatusFromSpeed(speed) {
    if (speed === null || speed === undefined) return null;
    if (speed >= SPEED_LANCAR_MIN) return "LANCAR";
    if (speed >= SPEED_PADAT_MIN) return "PADAT";
    return "MACET"; 
}

const pad = (n) => String(n).padStart(2, "0");
const toDmy = (ymd, sep) => ymd.split("-").reverse().join(sep);

export function resolvePeriod(filters) {
    const { period } = filters;

    if (period === "daily") {
        const { startDate, endDate } = filters;

        if (startDate > endDate) {
            throw BaseError. badRequest("startDate tidak boleh lebih besar dari endDate");
        }

        const gte = new Date(`${startDate}T00:00:00+07:00`);
        const lt = new Date(new Date(`${endDate}T00:00:00+07:00`).getTime() + DAY_MS);

        return {
            range: { gte, lt },
            fileLabel: `${toDmy(startDate, "-")} - ${toDmy(endDate, "-")}`,
            periodText: `${toDmy(startDate, "/")} - ${toDmy(endDate, "/")}`,
        };
    }

    if (period === "monthly") {
        const { month, year } = filters;

        return {
            range: {
                gte: new Date(Date.UTC(year, month - 1, 1) - WIB_OFFSET_MS),
                lt: new Date(Date.UTC(year, month, 1) - WIB_OFFSET_MS),
            },
            fileLabel: MONTH_NAMES[month - 1],
            periodText: `${MONTH_NAMES[month - 1]} ${year}`,
        };
    }

    const { year } = filters;
    
    return {
        range: {
            gte: new Date(Date.UTC(year, 0, 1) - WIB_OFFSET_MS),
            lt: new Date(Date.UTC(year + 1, 0, 1) - WIB_OFFSET_MS),
        },
        fileLabel: year,
        periodText: year,
    };
} 

const round1 = (n) => (n === null || n === undefined) ? null : Math.round(n * 10) / 10;

async function buildRows(cctvs, range, startNo = 1 ) {
    if (cctvs.length === 0) return [];

    const ids = cctvs.map((c) => c.id);

    const [countRows, speedRows, violationRows] = await Promise.all([
        prisma.trafficCount.groupBy({
            by: ["cctvId", "vehicleType"],
            where: { cctvId: { in: ids }, bucketStart: range },
            _sum: { count: true },
            _avg: { avgSpeedKmh: true },
        }),
        prisma.trafficCount.groupBy({
            by: ["cctvId"],
            where: { cctvId: { in: ids }, bucketStart: range, avgSpeedKmh: { not: null } },
            _avg: { avgSpeedKmh: true },
        }),
        prisma.violation.groupBy({
            by: ["cctvId"],
            where: { cctvId: { in: ids }, occurredAt: range },
            _count: { _all: true },
        }),
    ]);

    const countOf = new Map(countRows.map((r) => [`${r.cctvId}:${r.vehicleType}`, r._sum.count ?? 0]));
    const speedOf = new Map(speedRows.map((r) => [r.cctvId, r._avg.avgSpeedKmh]));
    const speedOfType = new Map(countRows.map((r) => [`${r.cctvId}:${r.vehicleType}`, r._avg.avgSpeedKmh]));
    const violationOf = new Map(violationRows.map((r) => [r.cctvId, r._count._all]));

    return cctvs.map((c, i) => {
        const rodaDua = countOf.get(`${c.id}:RODA_DUA`) ?? 0;
        const rodaTiga = countOf.get(`${c.id}:RODA_TIGA`) ?? 0;
        const rodaEmpat = countOf.get(`${c.id}:RODA_EMPAT`) ?? 0;
        const trukBus = countOf.get(`${c.id}:TRUK_BUS`) ?? 0;
        const avgSpeedKmh = round1(speedOf.get(c.id) ?? null);
        const roadStatus = roadStatusFromSpeed(avgSpeedKmh);

        return {
            no: startNo + i,
            cctvId: c.id,
            code: c.code,
            name: formatCctvName(c.code),
            totalVehicles: rodaDua + rodaTiga + rodaEmpat + trukBus,
            rodaDua,
            rodaTiga,
            rodaEmpat,
            trukBus,
            avgSpeedRodaDua: round1(speedOfType.get(`${c.id}:RODA_DUA`) ?? null),
            avgSpeedRodaTiga: round1(speedOfType.get(`${c.id}:RODA_TIGA`) ?? null),
            avgSpeedRodaEmpat: round1(speedOfType.get(`${c.id}:RODA_EMPAT`) ?? null),
            avgSpeedTrukBus: round1(speedOfType.get(`${c.id}:TRUK_BUS`) ?? null),
            totalViolations: violationOf.get(c.id) ?? 0,
            avgSpeedKmh,
            roadStatus,
            roadStatusLabel: roadStatus ? ROAD_STATUS_LABEL[roadStatus] : null,
        };
    });
}

const cctvWhere = (cctvIds) => (cctvIds === "all" ? {} : { id: { in: cctvIds } });

class ReportService {
    async traffic ({ cctvIds, page, limit, ...periodFilters }) {
        const { range } = resolvePeriod(periodFilters);
        const where = cctvWhere(cctvIds);

        const [total, cctvs] = await Promise.all([
            prisma.cctv.count({ where }),
            prisma.cctv.findMany({
                where, 
                select: { id: true, code: true },
                orderBy: { code: "asc" },
                skip: (page - 1) * limit,
                take: limit,
            }),
        ]);

        return {
            data: await buildRows(cctvs, range, (page - 1) * limit + 1),
            pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
        };
    }

    async exportTraffic({ cctvIds, ...periodFilters}) {
        const { range, fileLabel, periodText } = resolvePeriod(periodFilters);

        const cctvs = await prisma.cctv.findMany({
            where: cctvWhere(cctvIds),
            select: { id: true, code: true },
            orderBy: { code: "asc" },
        });

        const rows = await buildRows(cctvs, range);
        const hasData = rows.some((r) => r.totalVehicles > 0 || r.totalViolations > 0);

        return { rows, hasData, fileLabel, periodText };
    }
}

export default new ReportService();