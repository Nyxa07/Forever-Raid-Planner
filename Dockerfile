FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/

FROM deps AS web-build
RUN npm ci --ignore-scripts
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN npm run build

FROM caddy:2-alpine AS web
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=web-build /app/apps/web/dist /srv

FROM deps AS api
# Sans scripts : better-sqlite3 fournit ses binaires, npm tenterait sinon de le recompiler.
RUN npm ci --ignore-scripts --omit=dev -w @frp/api -w @frp/shared && npm cache clean --force
COPY packages/shared packages/shared
COPY apps/api/drizzle apps/api/drizzle
COPY apps/api/src apps/api/src
RUN mkdir data && chown node:node data
USER node
CMD ["node", "apps/api/src/server.ts"]
