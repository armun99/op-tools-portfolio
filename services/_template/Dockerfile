# Build context: monorepo root
FROM node:20-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY services/my-service/package.json services/my-service/package.json

RUN npm ci --workspace=@op-tools/my-service --include-workspace-root --omit=dev

FROM node:20-alpine AS production
WORKDIR /app

RUN apk add --no-cache ca-certificates

ENV NODE_ENV=production

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY services/my-service ./services/my-service

WORKDIR /app/services/my-service

CMD ["node", "index.js"]
