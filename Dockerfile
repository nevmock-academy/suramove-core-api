FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production

# Prisma butuh openssl
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --include=dev

COPY . .
RUN npx prisma generate --config prisma7.config.ts

EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy --config prisma7.config.ts && node src/server.js"]