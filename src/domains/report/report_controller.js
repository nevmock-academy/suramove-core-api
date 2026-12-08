import ReportService from "./report_service.js";
import BaseError from "../../base_classes/base_error.js";
import { parseQuery } from "../../utils/parse_query.js";
import { successResponse } from "../../utils/response.js";
import { buildTrafficWorkbook } from "./report_excel.js";
import { trafficReportQuerySchema, exportTrafficReportQuerySchema } from "./report_schema.js";

class ReportController {
    async traffic(req, res) {
        const filters = parseQuery(req, trafficReportQuerySchema);
        const { data, pagination } = await ReportService.traffic(filters);

        return successResponse(res, "Traffic report fetched successfully", data, 200, pagination);
    }

    async exportTraffic(req, res) {
        const filters = parseQuery(req, exportTrafficReportQuerySchema);
        const { rows, hasData, fileLabel, periodText } = await ReportService.exportTraffic(filters);

        if (!hasData) {
            throw BaseError.notFound("Tidak ada data laporan pada filter CCTV dan periode yang dipilih");
        }

        const workbook = buildTrafficWorkbook(rows, periodText);

        res.attachment(`Laporan Lalu Lintas - ${fileLabel}.xlsx`);
        await workbook.xlsx.write(res);

        return res.end();
    }
}

export default new ReportController();