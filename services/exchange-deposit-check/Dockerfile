FROM node:22-alpine

WORKDIR /app

COPY services/exchange-deposit-check/package.json ./services/exchange-deposit-check/
RUN cd services/exchange-deposit-check && npm install --omit=dev

COPY services/exchange-deposit-check ./services/exchange-deposit-check

WORKDIR /app/services/exchange-deposit-check

ENV EXCHANGE_DEPOSIT_CHECK_PORT=3102

EXPOSE 3102

CMD ["node", "index.js"]
