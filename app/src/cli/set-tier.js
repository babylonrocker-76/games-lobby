// Promuove/declassa un utente:  docker compose exec app node src/cli/set-tier.js <username> <guest|premium>
import { pool } from '../db.js';
import { redis, connectRedis } from '../redis.js';

const [username, tier] = process.argv.slice(2);
if (!username || !['guest', 'premium'].includes(tier)) {
  console.error('Uso: node src/cli/set-tier.js <username> <guest|premium>');
  process.exit(2);
}

const { rows } = await pool.query(
  'UPDATE users SET tier = $1 WHERE lower(username) = lower($2) RETURNING id, username, tier',
  [tier, username],
);
if (!rows[0]) {
  console.error('Utente non trovato');
  process.exit(1);
}
await connectRedis();
await redis.del([`cache:user:${rows[0].id}`, 'cache:lobby:stats']); // invalida la cache
console.log(`OK: ${rows[0].username} ora e' ${rows[0].tier.toUpperCase()}`);
await redis.quit();
await pool.end();
