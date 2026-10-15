const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

const PORT = process.env.PORT || 3000;
const URL = `http://localhost:${PORT}`;

function checkServerReady(url, maxRetries = 40, interval = 1000) {
  return new Promise((resolve) => {
    let attempts = 0;
    const check = () => {
      attempts++;
      const req = http.get(url, (res) => {
        if (res.statusCode) {
          resolve(true);
        } else {
          retry();
        }
      });
      req.on('error', () => retry());
      req.setTimeout(800, () => {
        req.abort();
        retry();
      });
    };

    const retry = () => {
      if (attempts >= maxRetries) {
        resolve(false);
      } else {
        setTimeout(check, interval);
      }
    };

    check();
  });
}

async function start() {
  console.log('[ieWorkFlow Desktop] Checking if local web application is running...');
  const isRunning = await checkServerReady(URL, 2, 500);

  let nextProcess = null;
  const isWin = process.platform === 'win32';
  const npmCmd = isWin ? 'npm.cmd' : 'npm';
  const npxCmd = isWin ? 'npx.cmd' : 'npx';

  if (!isRunning) {
    console.log('[ieWorkFlow Desktop] Starting Next.js server...');
    nextProcess = spawn(npmCmd, ['run', 'dev'], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, PORT: PORT.toString() },
      shell: true,
      stdio: 'inherit',
    });

    console.log('[ieWorkFlow Desktop] Waiting for Next.js server to be ready on port 3000...');
    const ready = await checkServerReady(URL, 45, 1000);
    if (!ready) {
      console.error('[ieWorkFlow Desktop] Next.js server took too long to start.');
    }
  } else {
    console.log('[ieWorkFlow Desktop] Next.js server is already active at ' + URL);
  }

  console.log('[ieWorkFlow Desktop] Launching Electron Desktop Workstation...');
  const electronProcess = spawn(npxCmd, ['electron', 'electron/main.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env },
    shell: true,
    stdio: 'inherit',
  });

  electronProcess.on('exit', (code) => {
    console.log(`[ieWorkFlow Desktop] Closed with exit code ${code}`);
    if (nextProcess) {
      try {
        if (isWin) {
          spawn('taskkill', ['/pid', nextProcess.pid, '/f', '/t']);
        } else {
          nextProcess.kill();
        }
      } catch (err) {
        // Ignored
      }
    }
    process.exit(code || 0);
  });
}

start().catch(err => {
  console.error('[ieWorkFlow Desktop] Error starting desktop application:', err);
  process.exit(1);
});
