FROM node:20-alpine

WORKDIR /usr/src/app

RUN apk add --no-cache ca-certificates

COPY package*.json ./

RUN npm install --production --no-optional && \
    npm cache clean --force

COPY . .

ENV ADDRESS_MONITORING_TABLE=transacteller_addresses
ENV ADDRESS_BOOK_TABLE=transacteller_addressbook
ENV HUGE_TRANSFERS_TABLE=transacteller_huge_transfers
ENV TRANSFER_LIMITS_TABLE=transacteller_limits

CMD ["node", "index.js"]
