FROM node:22-alpine AS base
WORKDIR /app
COPY package*.json ./
COPY packages/ ./packages/
COPY apps/api/package*.json ./apps/api/
RUN npm ci --workspace=@medislot/api --workspace=@medislot/shared --workspace=@medislot/config --workspace=@medislot/database

FROM base AS build
COPY apps/api/ ./apps/api/
RUN npm run build:packages && npm run build --workspace=@medislot/api

FROM node:22-alpine AS runtime
WORKDIR /app
RUN addgroup -S medislot && adduser -S medislot -G medislot
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
USER medislot
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/api/v1/health || exit 1
CMD ["node", "apps/api/dist/index.js"]
