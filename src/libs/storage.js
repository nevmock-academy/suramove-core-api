import { mkdir, writeFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.env.STORAGE_DIR ?? "storage");

const SAFE_KEY = /^[A-Za-z0-9/_.-]+$/;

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
    return createReadStream(toPath(key));
}