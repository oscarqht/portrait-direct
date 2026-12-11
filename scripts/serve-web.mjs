import { lstat, readFile, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const host = '127.0.0.1';
const rawPort = process.env.PORT ?? '4180';
const port = Number(rawPort);
if (!/^\d+$/.test(rawPort) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer from 1 to 65535');
}

let root;
async function load(file) {
  const path = await realpath(join(root, file));
  if (!path.startsWith(root + sep) || !(await lstat(path)).isFile()) {
    throw Object.assign(new Error('Not a built file'), { code: 'ENOENT' });
  }
  return readFile(path);
}

try {
  root = await realpath(fileURLToPath(new URL('../dist-web/', import.meta.url)));
  await load('index.html');
} catch (error) {
  console.error(`Web build not readable (${error.code ?? error.message}). Run npm run build:web first.`);
  process.exit(1);
}

const types = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
]);
const textType = 'text/plain; charset=utf-8';

createServer(async (req, res) => {
  const send = (status, type, body) => {
    res.writeHead(status, {
      'Content-Type': type,
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return send(405, textType, 'Method Not Allowed\n');
  }

  const [path] = req.url.split('?', 1);
  const health = path === '/healthz';
  const file = health || path === '/' || path === '/index.html' ? 'index.html'
    : /^\/assets\/[\w.-]+\.(?:js|css)$/.test(path) ? path.slice(1) : null;
  if (!file) return send(404, textType, 'Not Found\n');

  try {
    const body = await load(file);
    if (health) return send(200, textType, 'ok\n');
    return send(200, types.get(extname(file)), body);
  } catch (error) {
    if (health) return send(503, textType, 'Web build unavailable\n');
    if (error.code === 'ENOENT') return send(404, textType, 'Not Found\n');
    console.error('Unable to read built file:', error.code ?? error.message);
    return send(500, textType, 'Internal Server Error\n');
  }
}).listen(port, host, () => console.log(`Portrait Direct: http://${host}:${port}`));
