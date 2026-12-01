import DashboardService from "./dashboard_service.js";
import { successResponse } from "../../utils/response.js";

class DashboardController {
    async summary(req, res) {
        const data = await DashboardService.summary();

        return successResponse(res, "Dashboard summary fetched successfully", data);
    }
}

export default new DashboardController();