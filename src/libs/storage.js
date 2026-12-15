import { mkdir, writeFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(process.env.STORAGE_DIR ?? "storage");

const SAFE_KEY = /^[A-Za-z0-9/_.-]+$/;

const DUMMY_IMAGE_DIR = fileURLToPath(
    new URL("../../dummy/violations/", import.meta.url)
);

const DUMMY_IMAGE_KEYS = new Set([
    "dummy/violations/dummy_0.jpg",
    "dummy/violations/dummy_1.jpg",
    "dummy/violations/dummy_2.jpg",
    "dummy/violations/dummy_3.jpg",
]);

function toPath(key) {
    if (!SAFE_KEY.test(key) || key.includes("..")) {
        throw new Error(`Storage key tidak valid: ${key}`);
    }
    return path.join(ROOT, key);
}

export async function saveFile(key, buffer) {
    const filePath = toPath(key);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, buffer);
    return key;
}

export function readFileStream(key) {
    if (DUMMY_IMAGE_KEYS.has(key)) {
        return createReadStream(
            path.join(DUMMY_IMAGE_DIR, path.basename(key))
        );
    }

    return createReadStream(toPath(key));
}