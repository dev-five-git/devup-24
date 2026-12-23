# Devup24 product image: one container named devup24 with the screens (vinext, port 3000) and
# the API (127.0.0.1:8000, not published). Data lives in /data (SQLite devup24.db, secret.key).
#
#   docker run -d --name devup24 -p 3000:3000 -v devup24-data:/data devup24
#   docker exec devup24 devup24 setup-code
#
# Node 24 matches CI (setup-node 24).

FROM oven/bun:1.5-alpine AS bun

FROM node:24-alpine AS front
RUN apk add --no-cache libstdc++ libgcc
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
COPY apps/admin/package.json ./apps/admin/
COPY apps/front/package.json ./apps/front/
RUN bun install --frozen-lockfile --ignore-scripts
COPY apps/front ./apps/front
# Readable by the node user whatever the checkout's umask was.
RUN cd apps/front && bun run build && chmod -R a+rX dist/standalone

FROM rust:1.100-alpine AS api
RUN apk add --no-cache musl-dev cmake make perl clang
WORKDIR /app
COPY Cargo.lock Cargo.toml ./
COPY apis/api/Cargo.toml ./apis/api/
# Dependencies first so a source change does not rebuild them.
RUN mkdir -p apis/api/src && echo "fn main() {}" > apis/api/src/main.rs && \
    cargo build --release --locked && rm -rf apis/api/src
COPY apis/api ./apis/api
# vespera! writes the OpenAPI next to the screens; the build only needs the folders.
RUN mkdir -p apps/front apps/admin && touch apis/api/src/main.rs && \
    cargo build --release --locked

FROM node:24-alpine
ENV NODE_ENV=production \
    DEVUP24_DATA_DIR=/data \
    DEVUP24_CONTAINER=1 \
    DEVUP24_API_URL=http://127.0.0.1:8000
WORKDIR /app
COPY --from=front /app/apps/front/dist/standalone ./front
COPY --from=api /app/target/release/api /usr/local/bin/devup24
COPY --chmod=755 docker/start.sh /usr/local/bin/devup24-start
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:3000/login || exit 1
CMD ["devup24-start"]
