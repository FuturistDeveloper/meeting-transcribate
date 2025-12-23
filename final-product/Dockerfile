
FROM node:18-alpine3.17 AS base

# Install dependencies only when needed
FROM base AS deps
RUN apk add --no-cache libc6-compat python3 make g++
WORKDIR /app

# Install dependencies based on the preferred package manager
COPY package.json yarn.lock* package-lock.json* pnpm-lock.yaml* ./
RUN \
    if [ -f yarn.lock ]; then yarn --frozen-lockfile; \
    elif [ -f package-lock.json ]; then rm package-lock.json && yarn install --ignore-scripts; \
    elif [ -f pnpm-lock.yaml ]; then corepack enable && pnpm i --frozen-lockfile; \
    else echo "Lockfile not found." && exit 1; \
    fi

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Next.js telemetry disable
ENV NEXT_TELEMETRY_DISABLED 1

# Build-time environment variables (required for next build)
ARG NEXT_PUBLIC_APP_URL
ARG AUTH_SECRET
ARG DATABASE_URL
ARG GITHUB_OAUTH_TOKEN
ARG STRIPE_API_KEY
ARG STRIPE_WEBHOOK_SECRET
ARG NEXT_PUBLIC_STRIPE_PRO_MONTHLY_PLAN_ID
ARG NEXT_PUBLIC_STRIPE_PRO_YEARLY_PLAN_ID
ARG NEXT_PUBLIC_STRIPE_BUSINESS_MONTHLY_PLAN_ID
ARG NEXT_PUBLIC_STRIPE_BUSINESS_YEARLY_PLAN_ID

ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV AUTH_SECRET=$AUTH_SECRET
ENV DATABASE_URL=$DATABASE_URL
ENV GITHUB_OAUTH_TOKEN=$GITHUB_OAUTH_TOKEN
ENV STRIPE_API_KEY=$STRIPE_API_KEY
ENV STRIPE_WEBHOOK_SECRET=$STRIPE_WEBHOOK_SECRET
ENV NEXT_PUBLIC_STRIPE_PRO_MONTHLY_PLAN_ID=$NEXT_PUBLIC_STRIPE_PRO_MONTHLY_PLAN_ID
ENV NEXT_PUBLIC_STRIPE_PRO_YEARLY_PLAN_ID=$NEXT_PUBLIC_STRIPE_PRO_YEARLY_PLAN_ID
ENV NEXT_PUBLIC_STRIPE_BUSINESS_MONTHLY_PLAN_ID=$NEXT_PUBLIC_STRIPE_BUSINESS_MONTHLY_PLAN_ID
ENV NEXT_PUBLIC_STRIPE_BUSINESS_YEARLY_PLAN_ID=$NEXT_PUBLIC_STRIPE_BUSINESS_YEARLY_PLAN_ID

# Generate Prisma Client
RUN npx prisma generate

# Build the project
RUN \
    if [ -f yarn.lock ]; then yarn run build; \
    elif [ -f package-lock.json ]; then npm run build; \
    elif [ -f pnpm-lock.yaml ]; then corepack enable && pnpm run build; \
    else echo "Lockfile not found." && exit 1; \
    fi

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV production
ENV NEXT_TELEMETRY_DISABLED 1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV PORT 3000

CMD ["node", "server.js"]
