# Stage 1: Build static Next.js export (including bundled workouts/*.zwo)
FROM node:26-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Stage 2: Serve static PWA via lightweight Nginx (HTTP + HTTPS for Web Bluetooth)
FROM nginx:1.30-alpine AS runner

RUN apk add --no-cache openssl

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/10-ensure-certs.sh /docker-entrypoint.d/10-ensure-certs.sh
RUN chmod +x /docker-entrypoint.d/10-ensure-certs.sh

COPY --from=builder /app/out /usr/share/nginx/html

EXPOSE 80 443
CMD ["nginx", "-g", "daemon off;"]
