# The web app (API + pages) as one long-running server, for Qovery on AWS or any container host.
# Build from the repo root:  docker build -t hack-web .   Run:  docker run -p 3000:3000 --env-file .env hack-web
FROM node:22-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
COPY packages/shared/package.json packages/shared/
COPY packages/core/package.json packages/core/
COPY db/package.json db/
RUN npm ci --no-audit --no-fund --ignore-scripts -w @base/web -w @base/shared -w @base/core -w @base/db --include-workspace-root

FROM deps AS build
ARG APP_COMMIT=docker
ENV APP_COMMIT=$APP_COMMIT NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN npm run build -w @base/web

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY --from=build /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static
# Schema runner, so the container can migrate its own database: docker run ... node db/cli.ts migrate
COPY --from=build /repo/db ./db
COPY --from=build /repo/pack.config.ts ./pack.config.ts
COPY --from=build /repo/packs ./packs
COPY --from=build /repo/node_modules/postgres ./node_modules/postgres
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
CMD ["node", "apps/web/server.js"]
