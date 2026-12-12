import { ConflictError, UnauthorizedError } from "../domain/errors.js";
import type { PasswordHasher, TokenService } from "../lib/security.js";
import {
  toPublicUser,
  type PublicUser,
  type UserRepository,
} from "../repositories/user.repository.js";
import type { LoginInput, RegisterInput } from "../validation/auth.validation.js";

export interface AuthResult {
  user: PublicUser;
  token: string;
}

const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password";

export class AuthService {
  private readonly userRepo: UserRepository;
  private readonly passwordHasher: PasswordHasher;
  private readonly tokenService: TokenService;

  constructor(
    userRepo: UserRepository,
    passwordHasher: PasswordHasher,
    tokenService: TokenService,
  ) {
    this.userRepo = userRepo;
    this.passwordHasher = passwordHasher;
    this.tokenService = tokenService;
  }

  /**
   * Registers a standard USER account. Role is always forced server-side
   * so clients cannot escalate privileges during registration.
   */
  async register(input: RegisterInput): Promise<AuthResult> {
    const email = input.email.trim().toLowerCase();
    const name = input.name.trim();

    const existing = await this.userRepo.findByEmail(email);
    if (existing) {
      throw new ConflictError("An account with this email already exists", "EMAIL_IN_USE");
    }

    const passwordHash = await this.passwordHasher.hash(input.password);
    const created = await this.userRepo.create({
      name,
      email,
      passwordHash,
      role: "USER",
    });

    const token = this.tokenService.sign({ sub: created.id, role: created.role });
    return { user: toPublicUser(created), token };
  }

  /**
   * Authenticates an existing user, returning an identical generic error
   * for both unknown email and invalid password to prevent account enumeration.
   */
  async login(input: LoginInput): Promise<AuthResult> {
    const email = input.email.trim().toLowerCase();
    const user = await this.userRepo.findByEmail(email);

    if (!user) {
      throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
    }

    const isPasswordValid = await this.passwordHasher.verify(input.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
    }

    const token = this.tokenService.sign({ sub: user.id, role: user.role });
    return { user: toPublicUser(user), token };
  }
}
