import { createApp } from "./app.js";

const DEFAULT_PORT = 3000;
const parsedPort = Number(process.env.PORT);
const port = Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : DEFAULT_PORT;

const app = createApp();

app.listen(port, () => {
  console.log(`Server listening on port ${String(port)}`);
});
