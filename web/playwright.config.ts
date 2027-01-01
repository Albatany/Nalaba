import { defineConfig } from "@playwright/test";

const UKURAN = [
  [360, 800],
  [375, 667],
  [390, 844],
  [768, 1024],
  [1180, 820],
  [1366, 768],
  [1920, 1080],
] as const;

const python = process.platform === "win32" ? ".venv\\Scripts\\python.exe" : ".venv/bin/python";

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  fullyParallel: true,
  timeout: 60_000,
  // Banyak peramban berjalan bersamaan, jadi halaman bisa lebih lambat daripada pemakaian biasa.
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3000", locale: "id-ID", timezoneId: "Asia/Jakarta", screenshot: "only-on-failure" },
  projects: (["chromium", "webkit"] as const).flatMap((browserName) =>
    UKURAN.flatMap(([width, height]) =>
      (["light", "dark"] as const).map((colorScheme) => ({
        name: `${browserName}-${width}-${colorScheme}`,
        use: { browserName, colorScheme, viewport: { width, height }, hasTouch: width < 1024 },
      })),
    ),
  ),
  webServer: [
    {
      // Tanpa kunci model, agen menyelesaikan usulan dari kode. Ujinya cepat dan tidak memakai kuota.
      command: `${python} -m uvicorn main:app --port 8000`,
      cwd: "../api",
      env: { GOOGLE_API_KEY: "", NVIDIA_API_KEY: "", OPENROUTER_API_KEY: "" },
      url: "http://127.0.0.1:8000/api/health",
      reuseExistingServer: true,
    },
    { command: "node node_modules/next/dist/bin/next start --keepAliveTimeout 65000", url: "http://localhost:3000", reuseExistingServer: true },
  ],
});
