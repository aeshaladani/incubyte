import { loadConfig } from "./config/env.js";
import { createApp } from "./app.js";
import { createPrismaClient } from "./lib/prisma.js";
import { BcryptPasswordHasher, JwtTokenService } from "./lib/security.js";
import { PrismaUserRepository } from "./repositories/prismaUser.repository.js";
import { AuthService } from "./services/auth.service.js";

try {
  process.loadEnvFile();
} catch {
  // .env file is optional when environment variables are provided by the host.
}

const config = loadConfig();
const prisma = createPrismaClient();
const userRepo = new PrismaUserRepository(prisma);
const passwordHasher = new BcryptPasswordHasher();
const tokenService = new JwtTokenService(config.jwtSecret, config.jwtExpiresIn);
const authService = new AuthService(userRepo, passwordHasher, tokenService);

const app = createApp({ authService, tokenService });

app.listen(config.port, () => {
  console.log(`Server listening on port ${String(config.port)} (${config.nodeEnv})`);
});
