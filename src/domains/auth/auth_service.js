import BaseError from "../../base_classes/base_error.js";
import bcrypt from "bcrypt";
import prisma from "../../libs/prisma.js";
import mailer from "../../libs/mailer.js";
import logger from "../../utils/logger.js";
import { Prisma } from "@prisma/client";
import jwt from "jsonwebtoken";
import { createHash, randomBytes } from "node:crypto";
import { generateOtp, hashOtp, verifyOtp } from "../../utils/otp.js"

// Konfigurasi Verify dan Reset Password
const RESET_PURPOSE = "reset_password";
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS =  60 * 1000;
const OTP_MAX_ATTEMPTS = 3;
const RESET_TOKEN_TTL = "10m";

const escapeHtml = (str) =>
    String(str).replace(/[&<>"']/g, (c) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));

const hashRefreshToken = (token) =>
    createHash("sha256").update(token).digest("hex");

const passwordFingerprint = (passwordHash) =>
    createHash("sha256").update(passwordHash).digest("hex");

const signForgotToken = (email) =>
    jwt.sign(
        { email, purpose: "forgot_password" },
        process.env.JWT_RESET_SECRET,
        { expiresIn: Math.floor(OTP_TTL_MS / 1000) }
    );

const createRefreshToken = () =>
    randomBytes(48).toString("base64url");

const createAccessToken = (userId) =>
    jwt.sign(
        { userId },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "15m" }
    );

const refreshTokenExpiry = () =>
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

class AuthService {
    // Register
    async register(data) {
        const { name, email, password } = data;

        // CHECK EMAIL
        const existingUser = await prisma.user.findUnique({
            where: {
                email
            }
        });

        if (existingUser) {
            throw BaseError.invalidParams("Email sudah terdaftar");
        }

        try {
            // HASH PASSWORD
            const hashedPassword = await bcrypt.hash(password, 10);

            // INSERT USER
            const user = await prisma.user.create({
                data: {
                    name,
                    email,
                    password: hashedPassword
                }
            });

            return {
                id: user.id,
                name: user.name,
                email: user.email
            };

        } catch (error) {

            // HANDLE DUPLICATE EMAIL
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === "P2002"
            ) {
                throw BaseError.invalidParams("Email sudah terdaftar");
            }

            throw error;
        }
    }

    // Login
    async login(data) {
        const { email, password } = data;
        const DUMMY_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8.6U5G6u2k8l4/e3.P1y8u9r0/z9a.';


        const user = await prisma.user.findUnique({
            where: {
                email
            }
        });

        if (!user) {
            throw BaseError.unauthorized("Email atau password salah");
        }

        const passwordHash = user ? user.password : DUMMY_HASH;
        const isPasswordValid = await bcrypt.compare(password, passwordHash);

        if (!isPasswordValid) {
            throw BaseError.unauthorized("Email atau password salah");
        }
        
        const refreshToken = createRefreshToken();

        await prisma.session.create({
            data: {
                userId: user.id,
                refreshTokenHash: hashRefreshToken(refreshToken),
                expiresAt: refreshTokenExpiry(),
            },
        });

        return {
            id: user.id,
            name: user.name,
            email: user.email,
            token: createAccessToken(user.id),
            refreshToken,
        };
        
        
    }

    // Profile
    async profile(data) {
        const userId = Number(data.userId);

        if (!Number.isInteger(userId) || userId <= 0) {
            throw BaseError.unauthorized("Token tidak valid");
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                name: true,
                email: true,
                isVerified: true,
                createdAt: true,
            },
        });

        if (!user) {
            throw BaseError.unauthorized("User tidak ditemukan");
        }

        return user;
    }

    // Forgot Password
    async forgotpassword(data) {
        const { email } = data;

        const user = await prisma.user.findUnique({ where: { email } });

        if (!user) {
            return {
                message: "Jika email terdaftar, kode OTP telah dikirim.",
                forgot_token: signForgotToken(email),
            };
        }

        // Cegah spam email
        const lastOtp = await prisma.otpCode.findFirst({
            where: { email, purpose: RESET_PURPOSE },
            orderBy: { createdAt: "desc" },
        });

        if (
            lastOtp &&
            Date.now() - lastOtp.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS
        ) {
            return {
                message: "Jika email terdaftar, kode OTP telah dikirim. Kode baru dapat diminta setelah 60 detik.",
                forgot_token: signForgotToken(email),
            };
        }

        const otp = generateOtp();
        const codeHash = await hashOtp(otp);

        // Hanguskan OTP lama yang belum dipakai, lalu buat yang baru
        await prisma.$transaction([
            prisma.otpCode.updateMany({
                where: { email, purpose: RESET_PURPOSE, usedAt: null },
                data: { usedAt: new Date() },
            }),
            prisma.otpCode.create({
                data: {
                    email,
                    codeHash,
                    purpose: RESET_PURPOSE,
                    expiresAt: new Date(Date.now() + OTP_TTL_MS),
                },
            }),
        ]);

        mailer
            .sendMail({
                from: process.env.SMTP_FROM,
                to: email,
                subject: "Kode OTP Reset Password",
                text:
                    `Halo ${user.name},\n\n` +
                    `Kode OTP untuk reset password kamu: ${otp}\n` +
                    `Kode berlaku ${OTP_TTL_MS / 60000} menit. ` +
                    `Jangan bagikan kode ini ke siapa pun.\n\n` +
                    `Jika kamu tidak merasa meminta reset password, abaikan email ini.`,
                html:
                    `<p>Halo ${escapeHtml(user.name)},</p>` +
                    `<p>Kode OTP untuk reset password kamu:</p>` +
                    `<h2 style="letter-spacing:4px">${otp}</h2>` +
                    `<p>Kode berlaku ${OTP_TTL_MS / 60000} menit. ` +
                    `Jangan bagikan kode ini ke siapa pun.</p>` +
                    `<p>Jika kamu tidak merasa meminta reset password, abaikan email ini.</p>`,
            })
            .catch((error) => {
                logger.error(`Gagal kirim email reset password: ${error.message}`);
            });

        return {
            message: "Jika email terdaftar, kode OTP telah dikirim.",
            forgot_token: signForgotToken(email),
        };
    }

    // Verify OTP 
    async verifyotp(payload, data) {
        const { otp_verification } = data;
        const email = payload.email;

        const INVALID_OTP = "OTP tidak valid atau sudah kedaluwarsa";

        const record = await prisma.otpCode.findFirst({
            where: {
                email,
                purpose: RESET_PURPOSE,
                usedAt: null,
                expiresAt: { gt: new Date() },
                attempts: { lt: OTP_MAX_ATTEMPTS },
            },
            orderBy: { createdAt: "desc" },
        });

        if (!record) {
            throw BaseError.badRequest(INVALID_OTP);
        }

        const isOtpValid = await verifyOtp(otp_verification, record.codeHash);

        if (!isOtpValid) {
            await prisma.otpCode.update({
                where: { id: record.id },
                data: { attempts: { increment: 1 } },
            });
            throw BaseError.badRequest(INVALID_OTP);
        }

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) {
            throw BaseError.badRequest(INVALID_OTP);
        }

        // OTP hanya boleh dipakai sekali
        const claimed = await prisma.otpCode.updateMany({
            where: { id: record.id, usedAt: null },
            data: { usedAt: new Date() },
        });
        if (claimed.count === 0) {
            throw BaseError.badRequest(INVALID_OTP);
        }

        const resetToken = jwt.sign(
            {
                sub: user.id,
                purpose: "reset_password",
                pwd: passwordFingerprint(user.password),
            },
            process.env.JWT_RESET_SECRET,
            { expiresIn: RESET_TOKEN_TTL }
        );

        return { reset_token: resetToken, expires_in: 600 };
    }

    // Reset Password
    async resetpassword(reset, data) {
        const { password, password_confirmation } = data;

        const INVALID_TOKEN = "Reset token tidak valid atau sudah kedaluwarsa";

        if (password !== password_confirmation) {
            throw BaseError.invalidParams("Konfirmasi password tidak cocok");
        }

        const user = await prisma.user.findUnique({ where: { id: reset.sub } });
        if (!user) {
            throw BaseError.badRequest(INVALID_TOKEN);
        }

        // Token hanya valid selama password belum berubah (jadi sekali pakai)
        if (reset.pwd !== passwordFingerprint(user.password)) {
            throw BaseError.badRequest(INVALID_TOKEN);
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await prisma.$transaction(async (tx) => {
            await tx.user.update({
                where: { id: user.id },
                data: { password: hashedPassword },
            });

            // Password berubah -> semua sesi login lama keluar
            await tx.session.updateMany({
                where: { userId: user.id, revokedAt: null },
                data: { revokedAt: new Date() },
            });
        });

        return { message: "Password berhasil direset." };
    }

    async refresh(rawRefreshToken) {
        if (!rawRefreshToken) {
            throw BaseError.unauthorized("Refresh token tidak ditemukan");
        }

        const oldHash = hashRefreshToken(rawRefreshToken);
        const now = new Date();

        const session = await prisma.session.findUnique({
            where: { refreshTokenHash: oldHash },
            include: { user: true },
        });

        if (
            !session ||
            session.revokedAt ||
            session.expiresAt <= now
        ) {
            throw BaseError.unauthorized("Sesi tidak valid atau sudah kedaluwarsa");
        }

        const newRefreshToken = createRefreshToken();

        const updated = await prisma.session.updateMany({
            where: {
                id: session.id,
                refreshTokenHash: oldHash,
                revokedAt: null,
                expiresAt: { gt: now },
            },
            data: {
                refreshTokenHash: hashRefreshToken(newRefreshToken),
                expiresAt: refreshTokenExpiry(),
            },
        });

        if (updated.count !== 1) {
            throw BaseError.unauthorized("Refresh token sudah digunakan atau tidak valid");
        }

        return {
            id: session.user.id,
            name: session.user.name,
            email: session.user.email,
            token: createAccessToken(session.user.id),
            refreshToken: newRefreshToken,
        };
    }

    async logout(rawRefreshToken){
        if(rawRefreshToken) {
            await prisma.session.updateMany({
                where:{
                    refreshTokenHash: hashRefreshToken(rawRefreshToken),
                    revokedAt: null,
                },
                data:{
                    revokedAt: new Date(),
                }
            })
        }
        return {loggedOut: true}
    }
    async updateUsername({ userId, name }) {
    const id = Number(userId);

    if (!Number.isInteger(id) || id <= 0) {
        throw BaseError.unauthorized("Token tidak valid");
    }

    try {
        return await prisma.user.update({
            where: { id },
            data: { name: name.trim() },
            select: {
                id: true,
                name: true,
                email: true,
            },
        });
    } catch (error) {
        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2025"
        ) {
            throw BaseError.notFound("Pengguna tidak ditemukan");
        }

        throw error;
    }
}
}

export default new AuthService();
