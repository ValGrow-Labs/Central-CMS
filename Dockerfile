# Central CMS: the Next.js app plus the news automation scripts.
# Coolify runs the automation as scheduled tasks inside this container
# (`npm run automation`, `npm run cleanup`).
#
# Secrets (SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY) are runtime-only environment
# variables: never declare them as ARG or ENV here, or they end up in the image.

FROM node:22-alpine AS build
WORKDIR /app
# Public values, baked into the browser bundle at build time. Coolify passes them as build args.
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET=article-images
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET=$NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET \
    NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
# The same public values at runtime: the automation scripts read them from the environment.
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET=article-images
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET=$NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/next.config.mjs ./
COPY automation ./automation
COPY scripts ./scripts
COPY supabase ./supabase
USER node
EXPOSE 3000
# No fixed host: Node then listens on IPv4 and IPv6, so a health check on localhost works
# whether localhost resolves to 127.0.0.1 or ::1. wget (busybox) is in the image for that check:
# GET /api/public/live
CMD ["sh", "-c", "npx next start -p ${PORT:-3000}"]
