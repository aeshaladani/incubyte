import { Router } from "express";
import { AuthController } from "../controllers/auth.controller.js";
import type { AuthService } from "../services/auth.service.js";

export function createAuthRouter(authService: AuthService): Router {
  const router = Router();
  const controller = new AuthController(authService);

  router.post("/register", controller.register);
  router.post("/login", controller.login);

  return router;
}
