import type { Request, Response } from "express";
import type { AuthService } from "../services/auth.service.js";
import { loginSchema, registerSchema } from "../validation/auth.validation.js";

export class AuthController {
  private readonly authService: AuthService;

  constructor(authService: AuthService) {
    this.authService = authService;
  }

  register = async (req: Request, res: Response): Promise<void> => {
    const input = registerSchema.parse(req.body);
    const result = await this.authService.register(input);
    res.status(201).json(result);
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const input = loginSchema.parse(req.body);
    const result = await this.authService.login(input);
    res.status(200).json(result);
  };
}
