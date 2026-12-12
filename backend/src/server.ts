import { loadConfig } from "./config/env.js";
import { createApp } from "./app.js";

try {
  process.loadEnvFile();
} catch {
  // .env file is optional when environment variables are provided by the host.
}

const config = loadConfig();
const app = createApp();

app.listen(config.port, () => {
  console.log(`Server listening on port ${String(config.port)} (${config.nodeEnv})`);
});
