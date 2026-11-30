SHELL := /bin/bash

COMPOSE_FILE := infra/docker/compose.dev.yml
DOCKER_COMPOSE := docker compose --env-file .env -f $(COMPOSE_FILE)
PROJECT_NAME ?= $(shell awk -F= '/^PROJECT_NAME=/{print $$2}' .env 2>/dev/null | tail -n1)
PROJECT_NAME := $(if $(PROJECT_NAME),$(PROJECT_NAME),usdtx)

.PHONY: help init up down reset logs ps api-logs web-logs worker-logs db-gen migrate

help:
	@echo "Available targets:"
	@echo "  make init NAME=<project_name>  # Rename template and randomize ports"
	@echo "  make up                         # Start dev stack"
	@echo "  make down                       # Stop dev stack"
	@echo "  make reset                      # Stop and remove volumes"
	@echo "  make logs                       # Tail all logs"
	@echo "  make ps                         # Show containers status"
	@echo "  make api-logs                   # Tail API logs"
	@echo "  make web-logs                   # Tail Web logs"
	@echo "  make worker-logs                # Tail Worker logs"
	@echo "  make db-gen                     # Prisma generate"
	@echo "  make migrate                    # Prisma migrate dev"

init:
	@if [ -z "$(NAME)" ]; then echo "Usage: make init NAME=<project_name>"; exit 1; fi
	pnpm template:init $(NAME)

up:
	$(DOCKER_COMPOSE) up -d --build

down:
	$(DOCKER_COMPOSE) down

reset:
	$(DOCKER_COMPOSE) down -v --remove-orphans

logs:
	$(DOCKER_COMPOSE) logs -f --tail=200

ps:
	$(DOCKER_COMPOSE) ps

api-logs:
	$(DOCKER_COMPOSE) logs -f --tail=200 api

web-logs:
	$(DOCKER_COMPOSE) logs -f --tail=200 web

worker-logs:
	$(DOCKER_COMPOSE) logs -f --tail=200 worker

db-gen:
	$(DOCKER_COMPOSE) exec api pnpm --filter @$(PROJECT_NAME)/api db:gen

migrate:
	$(DOCKER_COMPOSE) exec api pnpm --filter @$(PROJECT_NAME)/api db:migrate
