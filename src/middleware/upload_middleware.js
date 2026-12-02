import multer from "multer";

export const uploadViolationImage = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024, files: 1 },
}).single("image");