import BaseRoutes from "../../base_classes/base_routes.js";
import tryCatch from "../../middleware/try_catcher.js";
import validateCredentials from "../../middleware/validate_credentials_middleware.js";
import aiApiKeyMiddleware from "../../middleware/ai_api_key_middleware.js";
import AiController from "./ai_controller.js";
import {heartbeatBodySchema, trafficCountsBodySchema} from "./ai_schema.js";
import { uploadViolationImage } from "../../middleware/upload_middleware.js";


class AiRoutes extends BaseRoutes {
    routes() {
        this.router.use(aiApiKeyMiddleware);

        this.router.get("/cctvs", [
            tryCatch(AiController.listCctvs),
        ]);

        this.router.post("/ingest/traffic-counts", [
            validateCredentials(trafficCountsBodySchema),
            tryCatch(AiController.ingestTrafficCounts),
        ]);

        this.router.post("/ingest/heartbeat", [
            validateCredentials(heartbeatBodySchema),
            tryCatch(AiController.heartbeat),
        ]);

        this.router.post("/ingest/violations", [
            uploadViolationImage,
            tryCatch(AiController.ingestViolation),
        ]);
    }
}

export default new AiRoutes().router;