import { timingSafeEqual } from "node:crypto";
import BaseError from "../base_classes/base_error.js";

export default function aiApiKeyMiddleware(req, res, next) {
    const expected = Buffer.from(process.env.AI_API_KEY ?? "");
    const given = Buffer.from(req.get("x-api-key") ?? "");

    if (expected.length === 0) {
        return next(BaseError.internalServer("AI_API_KEY belum diatur di .env"));
    }

    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
        return next(BaseError.unauthorized("API key tidak valid"));
    }

    next();
}