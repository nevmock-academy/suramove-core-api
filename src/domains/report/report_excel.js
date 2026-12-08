import ExcelJS from "exceljs";

const HEADERS = [
    "No", "Nama CCTV", "Total Kendaraan", "Roda 2", "Roda 3", "Roda 4", "Truk/Bus", "Kecepatan Rata-rata Roda 2", "Kecepatan Rata-rata Roda 3", "Kecepatan Rata-rata Roda 4", "Kecepatan Rata-rata Truk/Bus", "Total Pelanggaran", "Status Keadaan Jalan",
];

const WIDTHS = [6, 32, 16, 10, 10, 10, 10, 18, 18, 18, 20, 18, 22];

const SPEED_FORMAT = '0.0 "km/jam"';
const SPEED_COLUMNS = [8, 9, 10, 11];

export function buildTrafficWorkbook(rows, periodText) {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Laporan Lalu Lintas");

    sheet.addRow(["Laporan Lalu Lintas"]).font = { bold: true, size: 14 };
    sheet.addRow([`Periode: ${periodText}`]);
    sheet.addRow([]);

    const header = sheet.addRow(HEADERS);
    header.font = { bold: true };
    header.alignment = { horizontal: "center", vertical: "middle", wrapText: true };

    const speed = (v) => v ?? "-";

    for (const r of rows) {
        const row = sheet.addRow([
            r.no, r.name, r.totalVehicles, r.rodaDua, r.rodaTiga, r.rodaEmpat, r.trukBus,
            speed(r.avgSpeedRodaDua), speed(r.avgSpeedRodaTiga),
            speed(r.avgSpeedRodaEmpat), speed(r.avgSpeedTrukBus), 
            r.totalViolations, r.roadStatusLabel ?? "Tidak ada data",
        ]);

        for (const col of SPEED_COLUMNS) {
            const cell = row.getCell(col);
            if (typeof cell.value === "number") cell.numFmt = SPEED_FORMAT;
            cell.alignment = { horizontal: "right" };
        }
    }

    WIDTHS.forEach((w, i) => { sheet.getColumn(i + 1).width = w; });
    sheet.views = [{ state: "frozen", ySplit: 4 }];

    return workbook;
}