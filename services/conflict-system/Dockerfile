FROM node:22-alpine

WORKDIR /app

COPY services/conflict-system/package.json ./services/conflict-system/
RUN cd services/conflict-system && npm install --omit=dev

COPY services/conflict-system ./services/conflict-system

WORKDIR /app/services/conflict-system

ENV CONFLICT_SYSTEM_PORT=3101

EXPOSE 3101

CMD ["node", "index.js"]
