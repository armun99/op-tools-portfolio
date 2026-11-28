# Build context: monorepo root (see docker-compose.yml)
FROM node:22-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
COPY packages/shared-crypto/package.json packages/shared-crypto/package.json

RUN npm ci --workspace=@op-tools/web --include-workspace-root

FROM node:22-alpine AS build
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY apps/web ./apps/web
COPY packages/shared-crypto ./packages/shared-crypto

RUN npm run build -w @op-tools/web

FROM node:22-alpine AS production
WORKDIR /app

RUN apk add --no-cache ca-certificates

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

COPY --from=build /app/apps/web/.output ./.output

EXPOSE 3000

CMD ["node", ".output/server/index.mjs"]
