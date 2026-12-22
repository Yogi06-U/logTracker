FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json ./client/
COPY server/package.json ./server/
RUN npm ci --ignore-scripts
COPY tsconfig.base.json ./
COPY shared ./shared
COPY client ./client
COPY server ./server
RUN npm run build

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json ./client/
COPY server/package.json ./server/
RUN npm ci --omit=dev --ignore-scripts --workspace server \
    && mkdir /var/lib/logtrack \
    && chown node:node /var/lib/logtrack \
    && chmod 700 /var/lib/logtrack
COPY --from=build /app/client/dist ./client/dist
COPY --from=build /app/server/dist ./server/dist
COPY docker/start.mjs ./server/start.mjs
WORKDIR /app/server
USER node
EXPOSE 5000
CMD ["node", "start.mjs"]
