# ==============================================================================
# GORO S2JB - Multi-Stage Production Dockerfile for Web App & BullMQ Workers
# ==============================================================================

# Base image with libc6-compat for Alpine compatibility
FROM node:22-alpine AS base
WORKDIR /app
RUN apk add --no-cache libc6-compat curl procps

# Stage 1: Install dependencies
FROM base AS deps
COPY package.json package-lock.json* .npmrc* ./
# The npm cache survives between builds, so a changed lockfile only downloads what changed.
RUN --mount=type=cache,target=/root/.npm \
    npm ci --legacy-peer-deps || npm install --legacy-peer-deps

# Stage 2: Build the Next.js application
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN mkdir -p /app/public
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL="postgresql://postgres:postgres@postgres:5432/goro_s2jb?schema=public"
RUN npx prisma generate
# Next.js reuses its compile cache from the previous deploy instead of building from scratch.
RUN --mount=type=cache,target=/app/.next/cache \
    npm run build

# Stage 3: Production Runner
FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Setup non-root system user and group
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Writable runtime directories. Not recursive: every COPY below already sets its own owner,
# and a `chown -R /app` would rewrite ~1 GB of node_modules into a new layer on every deploy.
RUN mkdir -p /app/public /app/uploads/evidence /app/logs \
    && chown nextjs:nodejs /app /app/public /app/uploads /app/uploads/evidence /app/logs

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# Ordered from rarely to often changed: a code-only change leaves the node_modules layer
# cached and rebuilds only the layers after it.
COPY --chown=nextjs:nodejs --from=deps /app/node_modules ./node_modules
COPY --chown=nextjs:nodejs --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --chown=nextjs:nodejs --from=builder /app/package.json ./package.json
COPY --chown=nextjs:nodejs --from=builder /app/next.config.ts /app/tsconfig.json /app/prisma.config.ts ./
COPY --chown=nextjs:nodejs --from=builder /app/prisma ./prisma
COPY --chown=nextjs:nodejs --from=builder /app/public ./public
COPY --chown=nextjs:nodejs --from=builder /app/src ./src
COPY --chown=nextjs:nodejs --from=builder /app/.next ./.next

USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -f http://localhost:3000/api/health || exit 1

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["npm", "run", "start"]
