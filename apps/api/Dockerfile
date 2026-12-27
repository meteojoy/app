# A repó gyökeréből buildelendő: docker build -f apps/api/Dockerfile .
# Az image a GHCR-en nyilvános: titok soha nem kerülhet bele (ENV, ARG, bemásolt .env).
# A titkok futáskor jönnek a szerver /opt/meteojoy/.env fájljából (infra/compose.yml).
FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY packages/contracts/package.json packages/contracts/
RUN pnpm install --frozen-lockfile --filter api...
COPY apps/api apps/api
COPY packages/contracts packages/contracts
RUN pnpm --filter api... build \
 && pnpm --filter api deploy --prod --legacy /out

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out .
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "dist/main.js"]
