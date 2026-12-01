import prisma from "../../libs/prisma.js";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24* 60 * 60 * 1000;
const VEHICLE_TYPES = ["RODA_DUA", "RODA_TIGA", "RODA_EMPAT"];

function todayRangeWib(now = new Date()) {
    const w = new Date(now.getTime() + WIB_OFFSET_MS);
    const start  = new Date(Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate()) - WIB_OFFSET_MS);
    return { start, end: new Date(start.getTime() + DAY_MS) };
}

class DashboardService {
    async summary() {
        const now = new Date();
        const { start, end } = todayRangeWib(now);
        const where = { occurredAt: { gte: start, lt: end } };

        const [activeCctv, totalCctv, totalToday, topRaw, vehicleRaw] = await Promise.all([
            prisma.cctv.count({ where: { isActive: true, status: "ON"} }),
            prisma.cctv.count(),
            prisma.violation.count({ where }),
            prisma.violation.groupBy({
                by: ["cctvId"],
                where,
                _count: { _all: true },
                orderBy: { _count: { cctvId: "desc" } },
                take: 5,
            }),
            prisma.violation.groupBy({
                by: ["vehicleType"],
                where: { ...where, vehicleType: { in: VEHICLE_TYPES } },
                _count: { _all: true },
            }),
        ]);

        const cctvs = await prisma.cctv.findMany({
            where: { id: { in: topRaw.map((r) => r.cctvId) } },
            select: { id: true, code: true },
        });
        const codeById = new Map(cctvs.map((c) => [c.id, c.code]));

        const countByType = new Map(vehicleRaw.map((r) => [r.vehicleType, r._count._all]));
        const shownTotal = vehicleRaw.reduce((sum, r) => sum + r._count._all, 0);

        const hoursElapsed = Math.max(1, (now - start) / 3600000);

        return {
            date: new Date(now.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10),
            kpi: {
                activeCctv,
                totalCctv,
                totalViolationsToday: totalToday,
                avgViolationsPerHour: Number((totalToday / hoursElapsed).toFixed(1)),
            },
            topViolationPoints: topRaw.map((r) => ({
                cctvId: r.cctvId,
                code: codeById.get(r.cctvId) ?? null,
                total: r._count._all,
            })),
            vehicleTypes: VEHICLE_TYPES.map((vt) => {
                const total = countByType.get(vt) ?? 0;
                return {
                    vehicleType: vt,
                    total,
                    percentage: shownTotal ? Math.round((total / shownTotal) * 100) : 0,
                };
            }),
        }
    }
}

export { todayRangeWib };
export default new DashboardService();