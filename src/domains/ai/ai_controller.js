import AiService from "./ai_service.js";
import { successResponse } from "../../utils/response.js";
import { parseQuery } from "../../utils/parse_query.js";
import { listCctvsQuerySchema } from "./ai_schema.js";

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
}

export default new AiController();