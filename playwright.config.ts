import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Pruebas End to End: navegador real -> Next.js -> FastAPI -> PostgreSQL.
 * Usan su propia base de datos (sicna_e2e, se recrea al arrancar el backend) y sus propios puertos,
 * para no tocar los datos ni los servidores de desarrollo.
 */
const FRONT_PORT = 3100;
const BACK_PORT = 8104;
const backendDir = path.resolve(__dirname, process.env.E2E_BACKEND_DIR ?? "../srs-back");
const venvPython = path.join(backendDir, process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python");
const python = process.env.E2E_PYTHON ?? (existsSync(venvPython) ? venvPython : "python");
const resetDb = path.resolve(__dirname, "e2e/reset_db.py");

export default defineConfig({
  testDir: "./e2e/specs",
  testMatch: "**/*.e2e.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${FRONT_PORT}`,
    locale: "es-PE",
    timezoneId: "America/Lima",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: `"${python}" "${resetDb}" && "${python}" -m uvicorn main:app --port ${BACK_PORT}`,
      cwd: backendDir,
      url: `http://127.0.0.1:${BACK_PORT}/api`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        APP_ENV: "development",
        DB_NAME: "sicna_e2e",
        UPLOAD_DIR: path.resolve(__dirname, "test-results-uploads"),
        LOGIN_RATE_LIMIT: "10000",
        PUBLIC_REGISTRATION: "true",
        MFA_REQUIRED: "false",
        REDIS_URL: "",
        STORAGE_BACKEND: "local",
        PYTHONUTF8: "1",
      },
    },
    {
      command: `node node_modules/next/dist/bin/next start -p ${FRONT_PORT}`,
      url: `http://localhost:${FRONT_PORT}/login`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { API_BACKEND_URL: `http://127.0.0.1:${BACK_PORT}`, PUBLIC_REGISTRATION: "true" },
    },
  ],
});
