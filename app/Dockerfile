# --- build delle dipendenze (argon2 ha binding nativi) ---
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --no-audit --no-fund

# --- immagine finale minimale, non-root ---
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
# npm non serve a runtime: lo rimuoviamo per ridurre la superficie d'attacco
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY --from=deps --chown=root:root /app/node_modules ./node_modules
COPY --chown=root:root package.json ./
COPY --chown=root:root src ./src
COPY --chown=root:root public ./public
# il codice e' di root e in sola lettura: l'utente "node" non puo' modificarlo
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
