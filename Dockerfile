# Multi-stage Dockerfile for Floria SelfHub Server
# Stage 1: Build frontend
FROM node:22-alpine AS frontend-builder

WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && corepack prepare pnpm@latest --activate
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

# Stage 2: Build Rust server
FROM rust:1.99-slim AS rust-builder

WORKDIR /app

# Install build dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config \
    libssl-dev \
    sqlite3 \
    libsqlite3-dev \
    && rm -rf /var/lib/apt/lists/*

# Copy everything and build in one step (no dependency caching optimization)
COPY . .
RUN cargo build --release -p floria-server

# Stage 3: Runtime image
FROM debian:12-slim AS runtime

# Install runtime dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    libssl3 \
    sqlite3 \
    libsqlite3-0 \
    wget \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN useradd -r -s /bin/false -u 1001 floria

# Create data directory
RUN mkdir -p /data && chown floria:floria /data

# Copy binary and frontend assets
COPY --from=rust-builder /app/target/release/floria-server /usr/local/bin/floria-server
COPY --from=frontend-builder /app/dist /app/dist

# Switch to non-root user
USER floria

# Expose port
EXPOSE 8080

# Environment variables (set at runtime)
ENV SELFHUB_DATA_DIR=/data
ENV SELFHUB_STATIC_DIR=/app/dist
ENV SELFHUB_BIND=0.0.0.0:8080
ENV SELFHUB_POLL_INTERVAL=60
# SELFHUB_ADMIN_PASSWORD must be set at runtime
# SELFHUB_SECRETS_FILE can point to a JSON file with secrets

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:8080/health || exit 1

ENTRYPOINT ["floria-server"]