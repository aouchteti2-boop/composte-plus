# Une seule image : l'API Express livre aussi l'application web compilée.
FROM node:22-alpine AS web
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY web ./
RUN npm run build

FROM node:22-alpine AS api
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci
COPY backend ./
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production PORT=4000
WORKDIR /app/backend
COPY --from=api /app/backend/node_modules ./node_modules
COPY --from=api /app/backend/dist ./dist
COPY --from=api /app/backend/migrations ./migrations
COPY --from=api /app/backend/package.json ./
COPY --from=web /app/web/dist /app/web/dist
USER node
EXPOSE 4000
CMD ["node", "dist/server.js"]
