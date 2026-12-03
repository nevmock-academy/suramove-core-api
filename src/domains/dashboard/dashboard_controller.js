import DashboardService from "./dashboard_service.js";
import { successResponse } from "../../utils/response.js";

class DashboardController {
    async activeCctv(req, res) {
        const data = await DashboardService.activeCctv();
        return successResponse(res, "Active CCTV fetched successfully", data);
    }

    async totalViolations(req, res) {
        const data = await DashboardService.totalViolations();
        return successResponse(res, "Total violations fetched successfully", data);
    }

    async averageViolations(req, res) {
        const data = await DashboardService.averageViolations();
        return successResponse(res, "Average violations fetched successfully", data);
    }

    async today(req, res) {
        const data = await DashboardService.today();
        return successResponse(res, "Today date fetched successfully", data);
    }

    async alerts(req, res) {
        const data = await DashboardService.alerts();
        return successResponse(res, "Dashboard alerts fetched successfully", data);
    }

    async topViolationPoints(req, res) {
        const data = await DashboardService.topViolationPoints();
        return successResponse(res, "Top violation points fetched successfully", data);
    }

    async vehicleTypes(req, res) {
        const data = await DashboardService.vehicleTypes();
        return successResponse(res, "Violating vehicle types fetched successfully", data);
    }

    async violationCategories(req, res) {
        const data = await DashboardService.violationCategories();
        return successResponse(res, "Violation categories fetched successfully", data);
    }
}

export default new DashboardController();