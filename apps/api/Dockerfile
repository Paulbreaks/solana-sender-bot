FROM node:22-bookworm-slim

WORKDIR /app

RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates git openssh-client \
  && rm -rf /var/lib/apt/lists/*

RUN corepack enable
