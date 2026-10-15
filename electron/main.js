const { app, BrowserWindow, session, ipcMain, shell } = require('electron');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

let mainWindow = null;
let nextServerProcess = null;
const SERVER_PORT = process.env.PORT || 3000;
const SERVER_URL = `http://localhost:${SERVER_PORT}`;

// Modern standard Chrome User-Agent so Google, Microsoft, and Yahoo permit native sign-in without blocking
const CHROME_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Check if Next.js local server is responding
function checkServerReady(url, maxRetries = 30, interval = 1000) {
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

// Start Next.js development server if not already running
function startNextServerIfNeeded() {
  return new Promise(async (resolve) => {
    const isReady = await checkServerReady(SERVER_URL, 3, 500);
    if (isReady) {
      console.log(`[ieWorkFlow Desktop] Found existing Next.js server running at ${SERVER_URL}`);
      return resolve(SERVER_URL);
    }

    console.log(`[ieWorkFlow Desktop] Launching local Next.js server on port ${SERVER_PORT}...`);
    const isWin = process.platform === 'win32';
    const npmCmd = isWin ? 'npm.cmd' : 'npm';

    nextServerProcess = spawn(npmCmd, ['run', 'dev'], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, PORT: SERVER_PORT.toString() },
      shell: true,
      stdio: 'pipe',
    });

    nextServerProcess.stdout.on('data', (data) => {
      const msg = data.toString();
      if (msg.includes('Ready in') || msg.includes('started server') || msg.includes('Local:')) {
        resolve(SERVER_URL);
      }
    });

    nextServerProcess.stderr.on('data', (data) => {
      console.error(`[Next.js Error]: ${data}`);
    });

    // Fallback polling until ready
    checkServerReady(SERVER_URL, 45, 1000).then((ready) => {
      resolve(SERVER_URL);
    });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 650,
    icon: path.join(__dirname, '../public/logo.png'),
    title: 'ieWorkFlow Desktop Workstation',
    backgroundColor: '#18181b',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webviewTag: true,
      preload: path.join(__dirname, 'preload.js'),
      spellcheck: true,
    },
  });

  // Apply clean User-Agent on all sessions and partitions
  session.defaultSession.setUserAgent(CHROME_USER_AGENT);
  const browserPartitionSession = session.fromPartition('persist:ieworkflow_browser');
  browserPartitionSession.setUserAgent(CHROME_USER_AGENT);
  const appPartitionSession = session.fromPartition('persist:ieworkflow_app');
  appPartitionSession.setUserAgent(CHROME_USER_AGENT);

  // Load the desktop shell interface
  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Intercept web-contents creation to ensure webviews and OAuth popups work seamlessly
app.on('web-contents-created', (event, contents) => {
  contents.setUserAgent(CHROME_USER_AGENT);

  // Allow OAuth popups (e.g., Google or Microsoft OAuth authorization windows)
  contents.setWindowOpenHandler(({ url }) => {
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        width: 600,
        height: 700,
        autoHideMenuBar: true,
        webPreferences: {
          userAgent: CHROME_USER_AGENT,
        },
      },
    };
  });
});

// Setup IPC handlers
ipcMain.handle('get-server-url', () => SERVER_URL);
ipcMain.on('window-minimize', () => mainWindow?.minimize());
ipcMain.on('window-maximize', () => {
  if (mainWindow?.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow?.maximize();
  }
});
ipcMain.on('window-close', () => mainWindow?.close());
ipcMain.on('open-external', (event, url) => {
  if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
    shell.openExternal(url);
  }
});

// App lifecycle
app.whenReady().then(async () => {
  await startNextServerIfNeeded();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (nextServerProcess) {
    try {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', nextServerProcess.pid, '/f', '/t']);
      } else {
        nextServerProcess.kill();
      }
    } catch (e) {
      console.error('Error shutting down Next.js process:', e);
    }
  }

  if (process.platform !== 'darwin') {
    app.quit();
  }
});
