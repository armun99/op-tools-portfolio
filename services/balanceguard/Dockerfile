# Build context: monorepo root (see docker-compose.balanceguard.yml)
FROM node:20-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY services/balanceguard/package.json services/balanceguard/package.json
COPY packages/shared-crypto/package.json packages/shared-crypto/package.json
COPY packages/snapshot-quiet-window/package.json packages/snapshot-quiet-window/package.json
COPY packages/etherscan-queue/package.json packages/etherscan-queue/package.json

RUN npm ci --workspace=@op-tools/balanceguard --include-workspace-root --omit=dev

FROM node:20-alpine AS production
WORKDIR /app

RUN apk add --no-cache ca-certificates

ENV NODE_ENV=production
ENV NODE_OPTIONS=--dns-result-order=ipv4first

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY services/balanceguard ./services/balanceguard
COPY packages/shared-crypto ./packages/shared-crypto
COPY packages/snapshot-quiet-window ./packages/snapshot-quiet-window
COPY packages/etherscan-queue ./packages/etherscan-queue

WORKDIR /app/services/balanceguard

CMD ["node", "index.js"]
