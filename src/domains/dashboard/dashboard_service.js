import prisma from "../../libs/prisma.js";
import { formatCctvName } from "../../utils/cctv_name.js";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24* 60 * 60 * 1000;
const VEHICLE_TYPES = ["RODA_DUA", "RODA_TIGA", "RODA_EMPAT", "TRUK_BUS"];

const ALERT_STATUS = { MACET: "Macet", PADAT: "Padat Sekali", LANCAR: "Lancar" };
const ALERT_SEVERITY = { MACET: 0, PADAT: 1, LANCAR: 2 };

const ALERT_MESSAGE = {
    MACET: "Kepadatan lalu lintas tinggi, kemungkinan terjadi kemacetan",
    PADAT: "Kepadatan lalu lintas sangat tinggi, kemungkinan terjadi kemacetan parah",
    LANCAR: "Kepadatan lalu lintas normal, tidak ada kemacetan",
};

const CATEGORY_LABELS = {
    NO_HELMET: "Tidak memakai helm",
    OVER_CAPACITY: "Membawa penumpang berlebih",
    NO_SEATBELT: "Tidak menggunakan seatbelt",
    CONTRAFLOW: "Melawan arus",
    SPEEDING: "Melebihi batas kecepatan",
    TRAFFIC_SIGN: "Melanggar rambu lalu lintas",
}

function todayRangeWib(now = new Date()) {
    const w = new Date(now.getTime() + WIB_OFFSET_MS);
    const start  = new Date(Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate()) - WIB_OFFSET_MS);
    return { start, end: new Date(start.getTime() + DAY_MS) };
}

function todayWhere() {
    const { start, end } = todayRangeWib();
    return { occurredAt: { gte: start, lt: end } };
}

function buildCategories(rows) {
    const known = [];
    let other = 0;
    for (const r of rows) {
        const category = CATEGORY_LABELS[r.type];
        if (category) known.push({ type: r.type, category, total: r._count._all });
        else other += r._count._all;
    }
    known.sort((a, b) => b.total - a.total);
    if (other > 0) known.push ({ type: null, category: "Lainnya", total: other });
    return known;
}

class DashboardService {
    async activeCctv() {
        const [active, total] = await Promise.all([
            prisma.cctv.count({ where: { isActive: true, status: "ON" } }),
            prisma.cctv.count(),
        ]);
        return { active, total };
    }

    async totalViolations() {
        const total = await prisma.violation.count({ where: todayWhere() });
        return { total };
    }

    async averageViolations() {
        const [totalToday, totalCctv] = await Promise.all([
            prisma.violation.count({ where: todayWhere() }),
            prisma.cctv.count(),
        ]);
        return { average: totalCctv ? Number((totalToday / totalCctv).toFixed(1)) : 0 };
    }

    async today() {
        return { date: new Date(Date.now() + WIB_OFFSET_MS).toISOString().slice(0, 10) };
    }

    async alerts() {
        const rows = await prisma.cctv.findMany({
            where: { isActive: true, currentStatus: { in: Object.keys(ALERT_STATUS) } },
            select: { id: true, code: true, currentStatus: true, statusUpdatedAt: true },
        });

        rows.sort(
            (a, b) =>
                ALERT_SEVERITY[a.currentStatus] - ALERT_SEVERITY[b.currentStatus] ||
                (b.statusUpdatedAt?.getTime() ?? 0) - (a.statusUpdatedAt?.getTime() ?? 0) ||
                a.code.localeCompare(b.code)
        );

        return rows.slice(0, 5).map((r) => ({
            cctvId: r.id,
            code: r.code,
            name: formatCctvName(r.code),
            status: r.currentStatus,
            label: ALERT_STATUS[r.currentStatus],
            message: ALERT_MESSAGE[r.currentStatus],
            updatedAt: r.statusUpdatedAt,
        }));
    }

    async topViolationPoints() {
        const topRaw = await prisma.violation.groupBy({
            by: ["cctvId"],
            where: todayWhere(),
            _count: { _all: true },
            orderBy: { _count: { cctvId: "desc" } },
            take: 5,
        });

        const cctvs = await prisma.cctv.findMany({
            where: { id: { in: topRaw.map((r) => r.cctvId) } },
            select: { id: true, code: true },
        });

        const codeById = new Map(cctvs.map((c) => [c.id, c.code]));

        return topRaw.map((r) => ({
            cctvId: r.cctvId,
            code: codeById.get(r.cctvId) ?? null,
            total: r._count._all
        }));
    }

    async vehicleTypes() {
        const raw = await prisma.violation.groupBy({
            by: ["vehicleType"],
            where: { ...todayWhere(), vehicleType: { in: VEHICLE_TYPES } },
            _count: { _all: true },
        });

        const countByType = Object.fromEntries(raw.map((r) => [r.vehicleType, r._count._all]));
        const shownTotal = raw.reduce((sum, r) => sum + r._count._all, 0);

        return VEHICLE_TYPES.map((vt) => {
            const total = countByType[vt] || 0;
            return {
                vehicleType: vt,
                total,
                percentage: shownTotal ? Math.round((total / shownTotal) * 100) : 0,
            };
        });
    }

    async violationCategories() {
        const raw = await prisma.violation.groupBy({
            by: ["type"],
            where: todayWhere(),
            _count: { _all: true },
        });

        return buildCategories(raw);
    }
}    

export { todayRangeWib };
export default new DashboardService();