import Joi from "joi";

const dateOnlySchema = Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .custom((value, helpers) => {
        const date = new Date(`${value}T00:00:00.000Z`);

        if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
            return helpers.error("date.invalid");
        }

        return value;
    })
    .messages({
        "string.pattern.base": "{{#label}} harus memakai format YYYY-MM-DD",
        "date.invalid": "{{#label}} harus berupa tanggal kalender yang valid",
    });

export function parseCctvIds(value) {
    if (value === "all") return "all";

    const parts = value.split(",").map((p) => p.trim());
    const valid = parts.every((p) => /^\d+$/.test(p) && Number(p) > 0);

    return valid ? [...new Set(parts.map(Number))] : null;
}

const cctvIdsSchema = Joi.string()
    .trim()
    .custom((value, helpers) => parseCctvIds(value) ?? helpers.error("cctvIds.invalid"))
    .messages({
        "cctvIds.invalid": "cctvIds harus 'all' atau daftar id dipisah koma, contoh: 1,2,5",
        "any.required": "cctvIds wajib diisi",
        "string.empty": "cctvIds wajib diisi",
    });

const filterFields = {
    cctvIds: cctvIdsSchema.required(),
    period: Joi.string().valid("daily", "monthly", "yearly").required().messages({
        "any.only": "period harus daily, monthly, atau yearly",
        "any.required": "period wajib diisi",
    }),

    startDate: Joi.any().when("period", { is: "daily", then: dateOnlySchema.required(), otherwise: Joi.forbidden() }),
    endDate: Joi.any().when("period", { is: "daily", then: dateOnlySchema.required(), otherwise: Joi.forbidden() }),

    month: Joi.any().when("period", {
        is: "monthly",
        then: Joi.number().integer().min(1).max(12).required(),
        otherwise: Joi.forbidden(),
    }),
    year: Joi.any().when("period", {
        is: Joi.valid("monthly", "yearly"),
        then: Joi.number().integer().min(2000).max(2100).required(),
        otherwise: Joi.forbidden(),
    }),
};

export const trafficReportQuerySchema = Joi.object({
    ...filterFields,
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(20).default(20),
});

export const exportTrafficReportQuerySchema = Joi.object(filterFields);
