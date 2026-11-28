# Build context: monorepo root
FROM node:22-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY services/snapshot-watch/package.json services/snapshot-watch/package.json
COPY packages/shared-crypto/package.json packages/shared-crypto/package.json
COPY packages/etherscan-queue/package.json packages/etherscan-queue/package.json
COPY packages/snapshot-quiet-window/package.json packages/snapshot-quiet-window/package.json

RUN npm ci --workspace=@op-tools/snapshot-watch --include-workspace-root --omit=dev

FROM node:22-alpine AS production
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY services/snapshot-watch ./services/snapshot-watch
COPY packages/shared-crypto ./packages/shared-crypto
COPY packages/etherscan-queue ./packages/etherscan-queue
COPY packages/snapshot-quiet-window ./packages/snapshot-quiet-window

WORKDIR /app/services/snapshot-watch

ENV SNAPSHOT_WATCH_PORT=3106

EXPOSE 3106

CMD ["node", "index.js"]
