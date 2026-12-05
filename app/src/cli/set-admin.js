// Concede/revoca il ruolo di amministratore (pannello "Sala macchine"):
//   docker compose exec app node src/cli/set-admin.js <username> <on|off>
import { pool } from '../db.js';
import { redis, connectRedis } from '../redis.js';

const [username, flag] = process.argv.slice(2);
if (!username || !['on', 'off'].includes(flag)) {
  console.error('Uso: node src/cli/set-admin.js <username> <on|off>');
  process.exit(2);
}
const { rows } = await pool.query(
  'UPDATE users SET is_admin = $1 WHERE lower(username) = lower($2) RETURNING id, username, is_admin',
  [flag === 'on', username],
);
if (!rows[0]) {
  console.error('Utente non trovato');
  process.exit(1);
}
await connectRedis();
await redis.del(`cache:user:${rows[0].id}`);
console.log(`OK: ${rows[0].username} ${rows[0].is_admin ? 'ora e\' AMMINISTRATORE' : 'non e\' piu\' amministratore'}`);
await redis.quit();
await pool.end();
