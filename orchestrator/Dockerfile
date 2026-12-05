# Immagine unica per due servizi senza dipendenze npm:
#  - orchestrator: API interna chiamata dalla lobby (logica e whitelist dei giochi)
#  - docker-guard: unico processo con accesso al socket Docker, con allowlist minima
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY --chown=root:root package.json ./
COPY --chown=root:root src ./src
USER node
CMD ["node", "src/orchestrator.js"]
