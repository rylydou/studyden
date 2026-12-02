# Production image for the SvelteKit app (adapter-node, run with Bun).
# Build and run it with the database: docker compose up -d --build

FROM oven/bun:1.4.4-slim AS deps
WORKDIR /app
COPY package.json bun.lock ./
# All dependencies, for the build. Scripts are skipped: `prepare` needs the source.
RUN bun install --frozen-lockfile --ignore-scripts

FROM oven/bun:1.4.4-slim AS prod-deps
WORKDIR /app
COPY package.json bun.lock ./
# Only runtime dependencies (mysql2): the build imports them from node_modules.
RUN bun install --frozen-lockfile --production --ignore-scripts

FROM deps AS build
COPY . .
RUN bun run build

FROM oven/bun:1.4.4-slim
WORKDIR /app
ENV NODE_ENV=production \
    TZ=America/Chicago \
    PORT=3000
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/build ./build
COPY package.json ./
USER bun
EXPOSE 3000
CMD ["bun", "build/index.js"]
