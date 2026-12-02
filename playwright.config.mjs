// Testes de tela (Playwright) em WebKit (o motor do Safari no iPad/iPhone) e Chromium.
// Rode com: bash test-e2e.sh  (ou npm run test:e2e). Os navegadores ficam em .playwright-browsers/.
import { defineConfig, devices } from '@playwright/test';
import { createServer } from 'node:net';

// porta livre escolhida uma vez, no processo principal (os workers herdam a variável)
if (!process.env.LEMBRA_E2E_PORT) {
  process.env.LEMBRA_E2E_PORT = String(await new Promise((res, rej) => {
    const s = createServer().once('error', rej).listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
  }));
}
const PORT = process.env.LEMBRA_E2E_PORT;
const BASE = `http://127.0.0.1:${PORT}/`;

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  timeout: 60_000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: BASE,
    locale: 'pt-BR',
    acceptDownloads: true,
    // o modo offline já é conferido à parte; aqui o service worker só atrapalharia o isolamento
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'webkit-ipad', use: { ...devices['Desktop Safari'], viewport: { width: 820, height: 1180 } } },
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: `node tests/e2e/server.mjs ${PORT}`,
    url: BASE,
    reuseExistingServer: false,
    stdout: 'ignore',
  },
});
