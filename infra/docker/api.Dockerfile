# The API. Build from the repository root:
#   docker build -f infra/docker/api.Dockerfile -t relatrix-api .
# Before starting a new version, apply its migrations:
#   docker run --rm --env-file <env> relatrix-api node dist/database/migrate
FROM node:24-alpine AS build
WORKDIR /repo
RUN npm install -g pnpm@11.8.0
COPY . .
RUN pnpm install --frozen-lockfile --filter "@relatrix/api..."
RUN pnpm --filter "@relatrix/api..." build
RUN pnpm --filter @relatrix/api deploy --prod --legacy /out

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/package.json ./
COPY --from=build /repo/apps/api/dist ./dist
# For FILES_DIR=/data/files on a volume: a new volume takes over the owner
RUN mkdir -p /data/files && chown node:node /data/files
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3001}/api/health" || exit 1
CMD ["node", "dist/main"]
