import ContraflowService from "./contraflow_service.js";
import { successResponse } from "../../utils/response.js";
import { ZipArchive } from "archiver";
import { readFileStream } from "../../libs/storage.js";
import BaseError from "../../base_classes/base_error.js";
import { 
    listCctvQuerySchema,
    dailyViolationQuerySchema,
    monthlyViolationQuerySchema,
    exportDailyViolationQuerySchema,
    exportMonthlyViolationQuerySchema,
    imageQuerySchema,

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

function safeFilePart(value) {
    return String(value ?? "tanpa-data")
        .normalize("NFKD")
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
        .replace(/\s+/g, "_");
}
async function assertScreenshotExists(imageKey) {
    try {
        await new Promise((resolve, reject) => {
            const stream = readFileStream(imageKey);

            stream.once("open", () => {
                stream.destroy();
                resolve();
            });

            stream.once("error", reject);
        });
    } catch (error) {
        if (error.code === "ENOENT") {
            throw BaseError.notFound("Screenshot file not found");
        }

        throw error;
    }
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

async function sendViolationZip(res, violations, zipName) {
    if (violations.length === 0) {
        throw BaseError.notFound(
            "No violation data matches the selected filter"
        );
    }

    const files = await Promise.all(
        violations.map(async (violation) => {
            await assertScreenshotExists(violation.imageKey);

            return {
                stream: readFileStream(violation.imageKey),
                name: getZipEntryName(violation),
            };
        })
    );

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
        archive.append(file.stream, { name: file.name });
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
    const filters = parseQuery(req, imageQuerySchema);
    const { data, pagination } =
        await ContraflowService.image(filters);

    return successResponse(
        res,
        "Violations fetched successfully",
        data,
        200,
        pagination
    );
}
    async getViolationImage(req, res) {
        const imageKey = await ContraflowService.getImageKey(req.params.id);
        await assertScreenshotExists(imageKey);

        const stream = readFileStream(imageKey);
        stream.on("error", (error) => res.destroy(error));

        res.type("image/jpeg");
        return stream.pipe(res);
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
            "Monthly violations fetched successfully",
            data,
            200,
            pagination
        );
    }
    async listViolations(req, res) {
        const { period, ...filterQuery } = req.query;

        if (period !== "daily" && period !== "monthly") {
            throw BaseError.badRequest(
                "period must be either daily or monthly"
            );
        }

        const isDaily = period === "daily";
        const schema = isDaily
            ? dailyViolationQuerySchema
            : monthlyViolationQuerySchema;
        const filters = parseQuery({ query: filterQuery }, schema);

        const result = isDaily
            ? await ContraflowService.listDailyViolations(filters)
            : await ContraflowService.listMonthlyViolations(filters);

        return successResponse(
            res,
            `${isDaily ? "Daily" : "Monthly"} violations fetched successfully`,
            result.data,
            200,
            result.pagination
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