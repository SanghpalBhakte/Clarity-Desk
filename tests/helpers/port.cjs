// The local test server's port, one rule for every tool that starts or opens it (Playwright,
// tests/serve.mjs, board:compare, clear-pwa-cache, the install screenshots). The main folder and
// CI use 4173; a .claude/worktrees/<name> folder gets its own port (4200-4999, from its name), so
// sessions running side by side never share a server. PORT, when set, wins.
const path = require('path');

function folderPort(dir = __dirname) {
  const m = /[\\/]\.claude[\\/]worktrees[\\/]([^\\/]+)/.exec(path.resolve(dir));
  if (!m) return '4173';
  let h = 0;
  for (const c of m[1]) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return String(4200 + (h % 800));
}

function localPort() {
  return process.env.PORT || folderPort();
}

module.exports = { folderPort, localPort };
