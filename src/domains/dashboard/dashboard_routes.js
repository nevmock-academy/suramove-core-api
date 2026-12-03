import BaseRoutes from "../../base_classes/base_routes.js";
import tryCatch from "../../middleware/try_catcher.js";
import authMiddleware from "../../middleware/auth_middleware.js";
import DashboardController from "./dashboard_controller.js";

class DashboardRoutes extends BaseRoutes {
    routes() {
        this.router.use(authMiddleware);

        this.router.get("/active-cctv", [
            tryCatch(DashboardController.activeCctv)
        ]);

        this.router.get("/total-violations", [
            tryCatch(DashboardController.totalViolations)
        ]);

        this.router.get("/average-violations", [
            tryCatch(DashboardController.averageViolations)
        ]);

        this.router.get("/today", [
            tryCatch(DashboardController.today)
        ]);
        
        this.router.get("/alerts", [
            tryCatch(DashboardController.alerts)
        ]);

        this.router.get("/top-violation-points", [
            tryCatch(DashboardController.topViolationPoints)
        ]);

        this.router.get("/vehicle-types", [
            tryCatch(DashboardController.vehicleTypes)
        ]);

        this.router.get("/violation-categories", [
            tryCatch(DashboardController.violationCategories)
        ]);
    }
}

export default new DashboardRoutes().router;
