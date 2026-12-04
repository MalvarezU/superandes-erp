FROM node:24-slim

WORKDIR /app

# Install dependencies (including devDeps for build)
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

# Copy source
COPY . .

# Generate Prisma client and build
RUN npx prisma generate && npx nest build

# Run migrations and start
CMD ["sh", "-c", "npx prisma db push --accept-data-loss && (npx prisma db seed || true) && node dist/main.js"]

EXPOSE 3001