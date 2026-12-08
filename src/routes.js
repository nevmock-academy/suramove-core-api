import express from "express";
import authRoutes from "./domains/auth/auth_routes.js";
import cctvRoutes from "./domains/cctv/cctv_routes.js"
import userRoutes from "./domains/user/user_routes.js";
import dashboardRoutes from "./domains/dashboard/dashboard_routes.js";
import contraflowRoutes from "./domains/contraflow/contraflow_routes.js";
import aiRoutes from './domains/ai/ai_routes.js';
import reportRoutes from "./domains/report/report_routes.js";

const router = express.Router();

const appsRoutes = [
    {
        path: "/auth",
        route: authRoutes
    },
    {
        path: "/ai",
        route: aiRoutes
    },
    {
        path: "/cctv",
        route: cctvRoutes
    },
    {
        path: "/users",
        route: userRoutes
    },
    {
        path: "/dashboard",
        route: dashboardRoutes
    },
    {
        path: "/contraflow",
        route: contraflowRoutes
    },
    {
        path: "/report",
        route: reportRoutes
    }
];

appsRoutes.forEach(({ path, route }) => {
    router.use(`/v1${path}`, route);
});

export default router;
