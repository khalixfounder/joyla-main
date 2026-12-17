# JoySpace MVP: bitta konteyner — mijoz "/", hamkor "/partner", admin "/admin", API "/api"
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY mobile/package.json mobile/package-lock.json mobile/
COPY partner/package.json partner/package-lock.json partner/
COPY admin/package.json admin/package-lock.json admin/
RUN cd mobile && npm ci --no-audit --no-fund \
 && cd ../partner && npm ci --no-audit --no-fund \
 && cd ../admin && npm ci --no-audit --no-fund
COPY mobile mobile
COPY partner partner
COPY admin admin
COPY deploy/build.sh deploy/build.sh
RUN sh deploy/build.sh

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production DEMO_MODE=1 MIN_LEAD_MIN=0 PORT=8080
COPY services services
COPY deploy/server.mjs deploy/start.mjs deploy/
COPY --from=build /app/deploy/public deploy/public
EXPOSE 8080
CMD ["node", "deploy/start.mjs"]
