# The web app. Build from the repository root. The API's address is compiled
# into the pages, so each environment needs its own image:
#   docker build -f infra/docker/web.Dockerfile -t relatrix-web \
#     --build-arg NEXT_PUBLIC_API_URL=https://api.example.com/api \
#     --build-arg NEXT_PUBLIC_WS_URL=https://api.example.com .
# Optional: NEXT_PUBLIC_SITE_URL (the site's own address), NEXT_PUBLIC_SENTRY_DSN,
# and NEXT_PUBLIC_OPERATOR_NAME and NEXT_PUBLIC_CONTACT_EMAIL (for the privacy policy)
FROM node:24-alpine AS build
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_WS_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_SENTRY_DSN
ARG NEXT_PUBLIC_OPERATOR_NAME
ARG NEXT_PUBLIC_CONTACT_EMAIL
RUN test -n "$NEXT_PUBLIC_API_URL" && test -n "$NEXT_PUBLIC_WS_URL" \
  || (echo "Set the build args NEXT_PUBLIC_API_URL and NEXT_PUBLIC_WS_URL" && exit 1)
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_WS_URL=$NEXT_PUBLIC_WS_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_SENTRY_DSN=$NEXT_PUBLIC_SENTRY_DSN \
    NEXT_PUBLIC_OPERATOR_NAME=$NEXT_PUBLIC_OPERATOR_NAME \
    NEXT_PUBLIC_CONTACT_EMAIL=$NEXT_PUBLIC_CONTACT_EMAIL \
    NEXT_PUBLIC_ENABLE_MOCKS=false \
    NEXT_TELEMETRY_DISABLED=1 \
    BUILD_STANDALONE=true
WORKDIR /repo
RUN npm install -g pnpm@11.8.0
COPY . .
RUN pnpm install --frozen-lockfile --filter "@relatrix/web..."
RUN pnpm --filter "@relatrix/web..." build

FROM node:24-alpine
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
