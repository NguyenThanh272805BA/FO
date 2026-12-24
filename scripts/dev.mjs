import { spawn } from 'node:child_process';

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

function launch(name, args) {
  const child = spawn(npmCmd, args, {
    stdio: 'inherit',
    shell: isWindows,
  });

  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[FO Dev] Process "${name}" exited with code ${code}`);
    }
  });

  return child;
}

console.log('[FO Dev] Starting Backend API (port 4000) & Web Frontend (port 5173)...');
const apiProc = launch('backend-api', ['run', 'dev:api']);
const webProc = launch('web', ['run', 'dev:web']);

function shutdown() {
  apiProc.kill();
  webProc.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
