import AiService from "./ai_service.js";
import { successResponse } from "../../utils/response.js";
import { parseQuery } from "../../utils/parse_query.js";
import BaseError from "../../base_classes/base_error.js";
import { listCctvsQuerySchema, violationMetaSchema } from "./ai_schema.js";

function parseViolationMeta(raw) {
    let meta;
    try {
        meta = JSON.parse(raw ?? "");
    } catch {
        throw BaseError.badRequest("Field meta wajib berupa JSON");
    }

    const { error, value } = violationMetaSchema.validate(meta, { abortEarly: false, convert: true });
    if (error) {
        throw error;
    }

    return value;
}

class AiController {
    async listCctvs(req, res) {
        const { aiEnabled } = parseQuery(req, listCctvsQuerySchema);
        const data = await AiService.listCctvs({ aiEnabled });

        return successResponse(res, "CCTV list for AI worker", data);
    }

    async ingestTrafficCounts(req, res) {
        const data = await AiService.ingestTrafficCounts(req.body.items);

        return successResponse(res, "Traffic counts received", data);
    }

    async heartbeat(req, res) {
        const data = await AiService.heartbeat(req.body);

        return successResponse(res, "Heartbeat received", data);
    }

    async ingestViolation(req, res) {
        const meta = parseViolationMeta(req.body?.meta);
        const data = await AiService.ingestViolation(meta, req.file);

        return data.duplicate
            ? successResponse(res, "Violation already stored", data)
            : successResponse(res, "Violation stored", data, 201);
    }
}

export default new AiController();