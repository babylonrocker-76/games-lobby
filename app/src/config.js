// Configurazione da variabili d'ambiente: fallisce subito se mancano i segreti.
function required(name) {
  const v = process.env[name];
  if (!v || v.length === 0) {
    console.error(`[config] variabile d'ambiente mancante: ${name}`);
    process.exit(1);
  }
  return v;
}

const sessionSecret = required('SESSION_SECRET');
if (sessionSecret.length < 32) {
  console.error('[config] SESSION_SECRET deve essere lungo almeno 32 caratteri');
  process.exit(1);
}

export const config = {
  port: Number(process.env.PORT || 3000),
  isProd: process.env.NODE_ENV === 'production',
  trustProxy: Number(process.env.TRUST_PROXY || 1),
  sessionSecret,
  // origini ammesse per le richieste POST (controllo Origin anti-CSRF), separate da virgola
  allowedOrigins: (process.env.PUBLIC_ORIGIN || 'https://localhost:8443')
    .split(',').map((o) => o.trim().toLowerCase().replace(/\/$/, '')).filter(Boolean),
  redisUrl: required('REDIS_URL'),
  orchUrl: process.env.ORCH_URL || '',
  orchToken: process.env.ORCH_TOKEN || '',
  // metriche Prometheus (metrics.js): server separato, attivo solo con il token
  metricsPort: Number(process.env.METRICS_PORT || 9464),
  metricsToken: process.env.METRICS_TOKEN || '',
  sessionTtlSeconds: 2 * 60 * 60, // 2 ore, rinnovata a ogni richiesta (rolling)
  // Limiti di sicurezza
  maxConcurrentHashes: 4,   // argon2 e' CPU/memory-heavy: limitiamo i calcoli paralleli
  maxHashQueue: 32,
  loginMaxFailuresPerAccount: 5,
  loginLockSeconds: 15 * 60,
};
