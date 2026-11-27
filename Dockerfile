
FROM node:24.11.1-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit
COPY --chown=node:node server/ server/
COPY --chown=node:node public/ public/
COPY --chown=node:node scripts/ scripts/
COPY --chown=node:node migrations/ migrations/
COPY --chown=node:node design/themes/theme-tokens.json design/themes/
COPY --chown=node:node data/source-manifest.json data/strategy-defaults.json data/profile-defaults.json data/
ENV BIND_HOST=0.0.0.0 PORT=3000 PYTHON_EXECUTABLE=python3 SQLITE_PATH=/var/lib/campusfest/campusfest.sqlite
RUN mkdir -p /var/lib/campusfest /app/data/raw && chown node:node /var/lib/campusfest /app/data/raw
USER node
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server/index.ts"]
