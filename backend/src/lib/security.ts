import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { UnauthorizedError } from "../domain/errors.js";
import type { UserRole } from "../repositories/user.repository.js";

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
}

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(plain: string, passwordHash: string): Promise<boolean>;
}

export interface TokenService {
  sign(payload: AuthTokenPayload): string;
  verify(token: string): AuthTokenPayload;
}

export class BcryptPasswordHasher implements PasswordHasher {
  private readonly saltRounds: number;

  constructor(saltRounds = 10) {
    this.saltRounds = saltRounds;
  }

  async hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, this.saltRounds);
  }

  async verify(plain: string, passwordHash: string): Promise<boolean> {
    return bcrypt.compare(plain, passwordHash);
  }
}

export class JwtTokenService implements TokenService {
  private readonly secret: string;
  private readonly expiresIn: string;

  constructor(secret: string, expiresIn = "1h") {
    this.secret = secret;
    this.expiresIn = expiresIn;
  }

  sign(payload: AuthTokenPayload): string {
    const options: jwt.SignOptions = {
      subject: payload.sub,
      expiresIn: this.expiresIn as NonNullable<jwt.SignOptions["expiresIn"]>,
    };
    return jwt.sign({ role: payload.role }, this.secret, options);
  }

  verify(token: string): AuthTokenPayload {
    try {
      const decoded: unknown = jwt.verify(token, this.secret);
      if (typeof decoded !== "object" || decoded === null) {
        throw new UnauthorizedError("Invalid or expired token");
      }

      const sub: unknown = "sub" in decoded ? decoded.sub : undefined;
      const role: unknown = "role" in decoded ? decoded.role : undefined;

      if (typeof sub !== "string" || (role !== "USER" && role !== "ADMIN")) {
        throw new UnauthorizedError("Invalid or expired token");
      }

      return { sub, role };
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        throw err;
      }
      throw new UnauthorizedError("Invalid or expired token");
    }
  }
}
