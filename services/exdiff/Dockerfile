# Build context: monorepo root (see docker-compose.exdiff.yml)
FROM node:20-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY services/exdiff/package.json services/exdiff/package.json

RUN npm ci --workspace=@op-tools/exdiff --include-workspace-root --omit=dev

FROM node:20-alpine AS production
WORKDIR /app

RUN apk add --no-cache ca-certificates

ENV NODE_ENV=production
ENV NODE_OPTIONS=--dns-result-order=ipv4first

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY services/exdiff ./services/exdiff

WORKDIR /app/services/exdiff

CMD ["node", "index.js"]
