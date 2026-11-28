# Build context: monorepo root (see docker-compose.yml)
FROM node:20-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY services/transacteller/package.json services/transacteller/package.json
COPY packages/shared-crypto/package.json packages/shared-crypto/package.json
COPY packages/snapshot-quiet-window/package.json packages/snapshot-quiet-window/package.json
COPY packages/etherscan-queue/package.json packages/etherscan-queue/package.json

RUN npm ci --workspace=@op-tools/transacteller --include-workspace-root --omit=dev

FROM node:20-alpine AS production
WORKDIR /app

RUN apk add --no-cache ca-certificates

ENV NODE_ENV=production
ENV NODE_OPTIONS=--dns-result-order=ipv4first
ENV SPECIAL_MONITORS_TABLE=transacteller_special_monitors
ENV ADDRESS_MONITORING_TABLE=transacteller_addresses
ENV ADDRESS_BOOK_TABLE=transacteller_addressbook
ENV HUGE_TRANSFERS_TABLE=transacteller_huge_transfers
ENV TRANSFER_LIMITS_TABLE=transacteller_limits

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY services/transacteller ./services/transacteller
COPY packages/shared-crypto ./packages/shared-crypto
COPY packages/snapshot-quiet-window ./packages/snapshot-quiet-window
COPY packages/etherscan-queue ./packages/etherscan-queue

WORKDIR /app/services/transacteller

CMD ["node", "index.js"]
