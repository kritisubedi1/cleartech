FROM node:22-alpine AS build
WORKDIR /app
RUN npm i -g npm@11
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY packages/shared packages/shared
COPY apps/api apps/api
COPY question-bank question-bank
RUN npm run build -w @cleartech/shared && npm run build -w @cleartech/api

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app /app
WORKDIR /app/apps/api
EXPOSE 3000
# Apply pending migrations, then start. Seed manually: docker compose exec api npm run db:seed
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
