import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import electronPath from 'electron';
import path from 'node:path';
import './build-electron.mjs';

const server = await createServer({
  configFile: path.resolve(process.cwd(), 'vite.config.ts'),
});
await server.listen();
const devUrl = server.resolvedUrls?.local?.[0] || 'http://localhost:5173';
console.log(`[dev] Vite running at ${devUrl}`);

const child = spawn(String(electronPath), ['.'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_DEV_SERVER_URL: devUrl,
  },
});

const shutdown = async () => {
  child.kill();
  await server.close();
  process.exit(0);
};

child.on('close', async (code) => {
  await server.close();
  process.exit(code ?? 0);
});

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
