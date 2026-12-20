import { Router } from "express";
import { asyncHandler } from "../../lib/http.js";
import { parse } from "../../lib/validation.js";
import { publicCompany, publicUser, requireAuth } from "../../middleware/auth.js";
import { loginSchema, refreshSchema, registerSchema } from "./auth.schemas.js";
import { login, logout, refresh, refreshCookieOptions, register } from "./auth.service.js";

export const authRouter = Router();

authRouter.post(
  "/login",
  asyncHandler(async (req, res) => {
    const input = parse(loginSchema, req.body);
    const result = await login(input, req);
    res.cookie("refresh_token", result.refreshToken, refreshCookieOptions());
    res.json({
      data: {
        accessToken: result.accessToken,
        user: result.user,
        company: result.company,
      },
    });
  }),
);

authRouter.post(
  "/register",
  asyncHandler(async (req, res) => {
    const input = parse(registerSchema, req.body);
    const result = await register(input, req);
    res.cookie("refresh_token", result.refreshToken, refreshCookieOptions());
    res.status(201).json({
      data: {
        accessToken: result.accessToken,
        user: result.user,
        company: result.company,
      },
    });
  }),
);

authRouter.post(
  "/refresh",
  asyncHandler(async (req, res) => {
    const body = parse(refreshSchema, req.body ?? {});
    const cookieToken = (req.cookies as Record<string, string | undefined>)?.refresh_token;
    const token = cookieToken ?? body.refreshToken;
    if (!token) {
      res.status(401).json({
        error: { code: "SEM_REFRESH", message: "Sessão expirada. Faça login novamente." },
      });
      return;
    }
    const result = await refresh(token, req);
    res.cookie("refresh_token", result.refreshToken, refreshCookieOptions());
    res.json({
      data: {
        accessToken: result.accessToken,
        user: result.user,
        company: result.company,
      },
    });
  }),
);

authRouter.post(
  "/logout",
  asyncHandler(async (req, res) => {
    const cookieToken = (req.cookies as Record<string, string | undefined>)?.refresh_token;
    await logout(cookieToken);
    res.clearCookie("refresh_token", { path: "/api/auth" });
    res.status(204).end();
  }),
);

authRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    res.json({
      data: {
        user: publicUser(auth.user),
        company: publicCompany(auth.company),
      },
    });
  }),
);
