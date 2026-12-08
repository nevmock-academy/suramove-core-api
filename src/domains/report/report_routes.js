import BaseRoutes from "../../base_classes/base_routes.js";
import tryCatch from "../../middleware/try_catcher.js";
import authMiddleware from "../../middleware/auth_middleware.js";
import ReportController from "./report_controller.js";

class ReportRoutes extends BaseRoutes  {
    routes() {
        this.router.use(authMiddleware);

        this.router.get("/traffic", [
            tryCatch(ReportController.traffic),
        ]);
        
        this.router.get("/traffic/export", [
            tryCatch(ReportController.exportTraffic),
        ]);
    }
}

export default new ReportRoutes().router;