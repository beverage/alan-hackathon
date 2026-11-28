# The web app (API + pages) as one long-running server, for Qovery on AWS or any container host.
# Build from the repo root:  docker build -t 4kthisrepo-web .   Run:  docker run -p 3000:3000 --env-file .env 4kthisrepo-web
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
# Schema runner: at start the container sets up its own database (see CMD), so a deploy or a Qovery preview,
# whose database is cloned empty, needs nothing run from a laptop
COPY --from=build /repo/db ./db
COPY --from=build /repo/pack.config.ts ./pack.config.ts
COPY --from=build /repo/packs ./packs
COPY --from=build /repo/node_modules/postgres ./node_modules/postgres
# db/cli.ts seeds through the same private store as the app. Node loads its TypeScript source at startup.
COPY --from=build \
    /repo/apps/web/src/server/wearable-check-in.ts \
    /repo/apps/web/src/server/move-together-private.ts \
    /repo/apps/web/src/server/move-together-delegate.ts \
    /repo/apps/web/src/server/move-together-game.ts \
    /repo/apps/web/src/server/move-together-friends.ts \
    /repo/apps/web/src/server/move-together-memory.ts \
    /repo/apps/web/src/server/move-together-words.ts \
    /repo/apps/web/src/server/move-together-wording.ts \
    /repo/apps/web/src/server/move-together-ai.ts \
    ./apps/web/src/server/
COPY --from=build /repo/packages/core/src ./packages/core/src
COPY --from=build /repo/packages/core/package.json ./packages/core/package.json
COPY --from=build /repo/packages/shared/src ./packages/shared/src
COPY --from=build /repo/packages/shared/package.json ./packages/shared/package.json
COPY --from=build /repo/node_modules/zod ./node_modules/zod
COPY --from=build /repo/node_modules/@base ./node_modules/@base
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
# With a database: tables, and the demo data if it is empty (a restart keeps the demo state). A failed setup stops
# the container, so the reason shows in the deploy logs instead of a server that answers without tables.
CMD ["sh", "-c", "if [ -n \"$DATABASE_URL\" ]; then node db/cli.ts setup || exit 1; fi; exec node apps/web/server.js"]
