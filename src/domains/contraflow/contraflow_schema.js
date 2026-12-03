import Joi from "joi";

const dateOnlySchema = Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .custom((value, helpers) => {
        const date = new Date(`${value}T00:00:00.000Z`);

        if (
            Number.isNaN(date.getTime()) ||
            date.toISOString().slice(0, 10) !== value
        ) {
            return helpers.error("date.invalid");
        }

        return value;
    })
    .messages({
        "string.pattern.base": "{{#label}} harus memakai format YYYY-MM-DD",
        "date.invalid": "{{#label}} harus berupa tanggal kalender yang valid",
    });

const listCctvQuerySchema = Joi.object({
    search: Joi.string().trim().max(100).allow("").default(""),
});

const dailyViolationFilterSchema = Joi.object({
    cctvName: Joi.string().trim().min(1).max(100).required(),
    startDate: dateOnlySchema.required(),
    endDate: dateOnlySchema.required(),
});

const dailyViolationQuerySchema = dailyViolationFilterSchema.keys({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(15).default(15),
});

const exportDailyViolationQuerySchema = dailyViolationFilterSchema;

const monthlyViolationFilterSchema = Joi.object({
    cctvName: Joi.string().trim().min(1).max(100).required(),
    month: Joi.number().integer().min(1).max(12).required(),
    year: Joi.number().integer().min(2000).max(2100).required(),
});

const monthlyViolationQuerySchema = monthlyViolationFilterSchema.keys({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(15).default(15),
});

const exportMonthlyViolationQuerySchema = monthlyViolationFilterSchema;

const imageQuerySchema = Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(15).default(15),
});

export {
    listCctvQuerySchema,
    dailyViolationQuerySchema,
    exportDailyViolationQuerySchema,
    monthlyViolationQuerySchema,
    exportMonthlyViolationQuerySchema,
    imageQuerySchema,
};