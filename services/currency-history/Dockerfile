# Build context: monorepo root
FROM node:20-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY services/currency-history/package.json services/currency-history/package.json

RUN npm ci --workspace=@op-tools/currency-history --include-workspace-root --omit=dev

FROM node:20-alpine AS production
WORKDIR /app

RUN apk add --no-cache ca-certificates

ENV NODE_ENV=production
ENV CURRENCY_HISTORY_PORT=3104

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY services/currency-history ./services/currency-history

WORKDIR /app/services/currency-history

EXPOSE 3104

CMD ["node", "index.js"]
