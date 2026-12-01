import Joi from "joi";

const VEHICLE_TYPES = ["RODA_DUA", "RODA_TIGA", "RODA_EMPAT", "TRUK_BUS"];

const ISO_WITH_TIMEZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

export const listCctvsQuerySchema = Joi.object({
    aiEnabled: Joi.boolean().default(true),
});

export const trafficCountsBodySchema = Joi.object({
    items: Joi.array().min(1).max(500).required(),
});

export const trafficCountItemSchema = Joi.object({
    cctvCode: Joi.string().trim().required(),
    bucketStart: Joi.string().pattern(ISO_WITH_TIMEZONE).required()
        .messages({ "string.pattern.base": "bucketStart harus ISO 8601 dengan zona waktu (akhiran Z)" }),
    bucketMinutes: Joi.number().integer().min(1).max(60).default(5),
    vehicleType: Joi.string().valid(...VEHICLE_TYPES).required(),
    count: Joi.number().integer().min(0).required(),
    avgSpeedKmh: Joi.number().min(0).allow(null),
});

export const heartbeatBodySchema = Joi.object({
    cctvCodes: Joi.array().items(Joi.string().trim()).min(1).max(500).required(),
    at: Joi.string().pattern(ISO_WITH_TIMEZONE)
        .messages({ "string.pattern.base": "at harus ISO 8601 dengan zona waktu (akhiran Z)" }),
});