FROM node:24-bookworm-slim
WORKDIR /srv/zhiheng
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
ARG NPM_REGISTRY=https://registry.npmjs.org/
COPY package.json package-lock.json ./
COPY prisma/ ./prisma/
RUN npm ci --omit=dev --no-fund --no-audit --registry="$NPM_REGISTRY"
COPY deploy/cleanup.mjs ./deploy/
COPY app/ ./app/
COPY public/ ./public/
COPY health.ts tsconfig.json next.config.mjs ./
RUN npm run build && chown -R node:node .next && chmod -R a+rX prisma deploy public
ENV NODE_ENV=production
USER node
CMD ["sh","-ec","./node_modules/.bin/prisma migrate deploy && exec ./node_modules/.bin/next start -H 0.0.0.0 -p 3000"]
