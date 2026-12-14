import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { makeServer } from '../apps/server/dist/apps/server/src/app.js';

// A free playtest uses temporary scores. Production game servers still require MongoDB.
const origin = 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL;
process.env.WEB_ORIGIN = origin;
process.env.API_ORIGIN = origin;
process.env.ADMIN_TOKEN = randomBytes(48).toString('hex');
process.env.TRUST_PROXY = '1';
const game = await makeServer({ store: { production: false, uri: '', dataDir: '/tmp/chaos' } });
const server = createServer((req, res) => {
  const url = new URL(req.url, origin);
  const action = url.searchParams.get('action') ?? url.pathname.split('/').pop();
  if (!['health', 'ready', 'session', 'history', 'skin', 'feedback'].includes(action)) {
    res.writeHead(404).end();
    return;
  }
  req.url = ['health', 'ready'].includes(action) ? '/' + action : '/api/' + action;
  res.setHeader('Cache-Control', 'no-store');
  game.http.emit('request', req, res);
});
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, origin);
  req.url = '/socket.io/' + url.search;
  game.http.emit('upgrade', req, socket, head);
});
export default server;
