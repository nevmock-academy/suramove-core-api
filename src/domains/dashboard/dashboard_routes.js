import BaseRoutes from "../../base_classes/base_routes.js";
import tryCatch from "../../middleware/try_catcher.js";
import authMiddleware from "../../middleware/auth_middleware.js";
import DashboardController from "./dashboard_controller.js";

class DashboardRoutes extends BaseRoutes {
    routes() {
        this.router.use(authMiddleware);

        this.router.get("/summary", [
            tryCatch(DashboardController.summary)
        ]);
    }
}

export default new DashboardRoutes().router;
