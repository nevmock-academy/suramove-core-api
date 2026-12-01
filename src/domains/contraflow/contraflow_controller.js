import ContraflowService from "./contraflow_service.js";
import { successResponse } from "../../utils/response.js";
import { ZipArchive } from "archiver";
import { existsSync } from "node:fs";
import path from "node:path";
import BaseError from "../../base_classes/base_error.js";
import { 
    listCctvQuerySchema,
    dailyViolationQuerySchema,
    monthlyViolationQuerySchema,
    exportDailyViolationQuerySchema,
    exportMonthlyViolationQuerySchema,

 } from "./contraflow_schema.js";

function parseQuery(req, schema) {
    const { error, value } = schema.validate(req.query, {
        abortEarly: false,
        convert: true,
    });

    if (error) {
        error.source = "query";
        throw error;
    }

    return value;
}
// Lokasi img 
const MOCK_IMAGE_DIR = path.resolve(
    process.cwd(),
    "src",
    "domains",
    "contraflow",
    "mockimgcontraflow"
);

function safeFilePart(value) {
    return String(value ?? "tanpa-data")
        .normalize("NFKD")
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
        .replace(/\s+/g, "_");
}

function getScreenshotPath(imageKey) {
    const filename = path.basename(imageKey);
    const absolutePath = path.join(MOCK_IMAGE_DIR, filename);

    if (!existsSync(absolutePath)) {
        throw BaseError.notFound(`Screenshot file not found: ${filename}`);
    }

    return absolutePath;
}

function getZipEntryName(violation) {
    const occurredAt = new Date(violation.occurredAt);
    const date = occurredAt.toISOString().slice(0, 10);
    const time = occurredAt.toISOString().slice(11, 19).replace(/:/g, "-");

    return [
        date,
        time,
        safeFilePart(violation.plateNumber),
        safeFilePart(violation.description),
        safeFilePart(violation.id),
    ].join("_") + ".jpg";
}

function sendViolationZip(res, violations, zipName) {
    if (violations.length === 0) {
        throw BaseError.notFound(
            "No violation data matches the selected filter"
        );
    }

    
    const files = violations.map((violation) => ({
        path: getScreenshotPath(violation.imageKey),
        name: getZipEntryName(violation),
    }));

    const archive = new ZipArchive({
        zlib: { level: 9 },
    });

    archive.on("error", (error) => {
        res.destroy(error);
    });

    res.type("application/zip");
    res.attachment(zipName);
    archive.pipe(res);

    for (const file of files) {
        archive.file(file.path, { name: file.name });
    }

    return archive.finalize();
}

class ContraflowController {
    async listCctv(req, res) {
        const { search } = parseQuery(req, listCctvQuerySchema);
        const data = await ContraflowService.listCctv(search);

        return successResponse(res, "CCTV list fetched successfully", data);
    }

    async image(req, res) {
        const data = await ContraflowService.image();

        return successResponse(res, "Violations fetched successfully", data);
    }

    async listDailyViolations(req, res) {
        const filters = parseQuery(req, dailyViolationQuerySchema);
        const { data, pagination } = await ContraflowService.listDailyViolations(filters);

        return successResponse(
            res,
            "Daily violations fetched successfully",
            data,
            200,
            pagination
        );
    }

    async listMonthlyViolations(req, res) {
        const filters = parseQuery(req, monthlyViolationQuerySchema);
        const { data, pagination } = await ContraflowService.listMonthlyViolations(filters);

            return successResponse(
            res,
            "Monthlyviolations fetched successfully",
            data,
            200,
            pagination
        );
    }

    async exportDailyViolations(req, res) {
        const filters = parseQuery(req, exportDailyViolationQuerySchema);
        const violations =
            await ContraflowService.exportDailyViolations(filters);

        const zipName = [
            safeFilePart(filters.cctvName),
            filters.startDate,
            filters.endDate,
        ].join("_") + ".zip";

        return sendViolationZip(res, violations, zipName);
    }

    async exportMonthlyViolations(req, res) {
        const filters = parseQuery(req, exportMonthlyViolationQuerySchema);
        const violations =
            await ContraflowService.exportMonthlyViolations(filters);

        const month = String(filters.month).padStart(2, "0");
        const zipName =
            `${safeFilePart(filters.cctvName)}_${filters.year}-${month}.zip`;

        return sendViolationZip(res, violations, zipName);
    }

    async exportViolations(req, res) {
    const { period, ...filterQuery } = req.query;

    if (period !== "daily" && period !== "monthly") {
        throw BaseError.badRequest(
            "period must be either daily or monthly"
        );
    }

    const isDaily = period === "daily";
    const schema = isDaily
        ? exportDailyViolationQuerySchema
        : exportMonthlyViolationQuerySchema;

    // Validasi field filter dengan schema periode yang dipilih.
    const filters = parseQuery({ query: filterQuery }, schema);

    const violations = isDaily
        ? await ContraflowService.exportDailyViolations(filters)
        : await ContraflowService.exportMonthlyViolations(filters);

    const periodLabel = isDaily
        ? `${filters.startDate}_${filters.endDate}`
        : `${filters.year}-${String(filters.month).padStart(2, "0")}`;

    const zipName =
        `${safeFilePart(filters.cctvName)}_${periodLabel}.zip`;

    return sendViolationZip(res, violations, zipName);
}
}

export default new ContraflowController();