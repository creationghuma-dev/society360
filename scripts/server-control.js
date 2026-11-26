/**
 * Society360 - Server Control Manager (Start / Stop / Status)
 * Provides reliable cross-platform server ON/OFF controls for local testing.
 */

const fs = require('fs');
const path = require('path');
const { spawn, execSync } = require('child_process');
const http = require('http');

const PID_FILE = path.resolve(__dirname, '../.server.pid');
const SERVER_SCRIPT = path.resolve(__dirname, '../backend/local-server/server.js');
const HOST = '127.0.0.1';
const PORT = 3000;

function checkHealth() {
  return new Promise((resolve) => {
    const req = http.get(`http://${HOST}:${PORT}/api/health`, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve(parsed.success === true);
        } catch {
          resolve(false);
        }
      });
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function getPortProcessId(port = 3000) {
  if (process.platform === 'win32') {
    try {
      const output = execSync(`netstat -ano | findstr :${port}`).toString();
      const lines = output.split('\n').map(l => l.trim()).filter(Boolean);
      for (const line of lines) {
        if (line.includes('LISTENING')) {
          const parts = line.split(/\s+/);
          const pid = parts[parts.length - 1];
          return parseInt(pid, 10);
        }
      }
    } catch {
      return null;
    }
  }
  return null;
}

async function startServer() {
  const isHealthy = await checkHealth();
  if (isHealthy) {
    console.log('[Society360] Server is ALREADY RUNNING at http://' + HOST + ':' + PORT);
    return;
  }

  console.log('[Society360] Turning server ON...');

  const out = fs.openSync(path.resolve(__dirname, '../server.log'), 'a');
  const err = fs.openSync(path.resolve(__dirname, '../server.log'), 'a');

  let child;
  child = spawn(process.execPath, [SERVER_SCRIPT], {
    detached: true,
    stdio: ['ignore', out, err],
    windowsHide: true
  });

  child.unref();
  fs.writeFileSync(PID_FILE, String(child.pid), 'utf8');

  // Poll until healthy
  let attempts = 0;
  while (attempts < 15) {
    await new Promise(r => setTimeout(r, 600));
    if (await checkHealth()) {
      console.log('====================================================');
      console.log('  Society360 SERVER IS NOW ON!');
      console.log(`  Access URL:  http://${HOST}:${PORT}`);
      console.log(`  Process PID: ${child.pid}`);
      console.log('  To turn OFF: Run stop-server.bat or npm run stop');
      console.log('====================================================');
      return;
    }
    attempts++;
  }

  console.log('[Society360] Server starting up. URL: http://' + HOST + ':' + PORT);
}

async function stopServer() {
  console.log('[Society360] Turning server OFF...');

  // 1. Try graceful HTTP shutdown
  try {
    await new Promise((resolve) => {
      const req = http.request({
        hostname: HOST,
        port: PORT,
        path: '/api/server/shutdown',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      }, () => resolve(true));
      req.on('error', () => resolve(false));
      req.setTimeout(1500, () => { req.destroy(); resolve(false); });
      req.end();
    });
  } catch (e) {
    // ignore
  }

  // 2. Kill by port PID if still listening
  const activePid = getPortProcessId(PORT);
  if (activePid) {
    try {
      if (process.platform === 'win32') {
        execSync(`taskkill /F /PID ${activePid}`);
      } else {
        process.kill(activePid);
      }
    } catch {
      // ignore
    }
  }

  // 3. Remove PID file
  if (fs.existsSync(PID_FILE)) {
    try {
      const savedPid = parseInt(fs.readFileSync(PID_FILE, 'utf8').trim(), 10);
      if (savedPid && process.platform === 'win32') {
        execSync(`taskkill /F /PID ${savedPid} >nul 2>&1`);
      }
    } catch {
      // ignore
    }
    try { fs.unlinkSync(PID_FILE); } catch {}
  }

  await new Promise(r => setTimeout(r, 800));
  const isHealthy = await checkHealth();
  if (!isHealthy) {
    console.log('====================================================');
    console.log('  Society360 SERVER IS NOW OFF.');
    console.log('====================================================');
  } else {
    console.warn('[Society360] Warning: Server may still be running.');
  }
}

async function showStatus() {
  const isHealthy = await checkHealth();
  const portPid = getPortProcessId(PORT);
  let pid = portPid || 'None';
  if (!portPid && fs.existsSync(PID_FILE)) {
    pid = fs.readFileSync(PID_FILE, 'utf8').trim();
  }

  console.log('====================================================');
  console.log('  Society360 Server Status: ' + (isHealthy ? 'ONLINE (ON)' : 'OFFLINE (OFF)'));
  console.log('  Host/Port:   http://' + HOST + ':' + PORT);
  console.log('  Active PID:  ' + pid);
  console.log('====================================================');
}

const command = process.argv[2] || 'status';
switch (command) {
  case 'start':
    startServer();
    break;
  case 'stop':
    stopServer();
    break;
  case 'status':
    showStatus();
    break;
  default:
    console.log('Usage: node scripts/server-control.js [start|stop|status]');
}
