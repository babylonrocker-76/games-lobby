// Usato dal HEALTHCHECK di docker compose (nessuna dipendenza esterna)
import http from 'node:http';

const req = http.get({ host: '127.0.0.1', port: process.env.PORT || 3000, path: '/healthz', timeout: 2500 }, (res) => {
  process.exit(res.statusCode === 200 ? 0 : 1);
});
req.on('error', () => process.exit(1));
req.on('timeout', () => { req.destroy(); process.exit(1); });
