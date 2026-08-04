FROM node:22-alpine
WORKDIR /app

COPY shared/ ./shared/
RUN cd shared && npm install && npm run build

COPY server/package*.json ./server/
RUN cd server && npm install

COPY web/package*.json ./web/
RUN cd web && npm install

COPY server/ ./server/
COPY web/ ./web/

RUN cd web && npm run build
RUN cd server && npm run build

ENV PORT=3001
ENV DATA_DIR=/data
VOLUME /data
EXPOSE 3001

WORKDIR /app/server
CMD ["node", "dist/index.js"]
