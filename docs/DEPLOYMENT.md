# Self-Hosted Docker Deployment

Abhyas runs in a single production container (`abhyas`) on internal port `8080`, mapped by default to host port `8460`.

## Prerequisites

- Linux homelab host with Docker Engine & Docker Compose v2
- Local POSIX/Linux filesystem directories for SQLite WAL & backups (do **not** mount NTFS or exFAT for `/app/data`):
  ```bash
  sudo mkdir -p /opt/abhyas/data /opt/abhyas/backups
  sudo chown -R 1001:1001 /opt/abhyas/data /opt/abhyas/backups
  ```

## Option 1: Build & Run Locally

```bash
export SESSION_SECRET="$(openssl rand -hex 32)"
docker compose up -d --build
```

## Option 2: Pull from GitHub Container Registry (GHCR)

```bash
export SESSION_SECRET="$(openssl rand -hex 32)"
docker compose -f docker-compose.ghcr.yml pull
docker compose -f docker-compose.ghcr.yml up -d
```

## Optional Integration Profiles

- **Isolated Code Runner**: `docker compose --profile runner up -d` (sets `RUNNER_ENABLED=true` and `RUNNER_URL=http://abhyas-runner:8090` in `.env`)
- **Local Ollama AI Mentor**: `docker compose --profile ai up -d` (configure endpoint `http://abhyas-ollama:11434` inside Settings → Integrations)

## Health & Readiness Probes (Uptime Kuma)

- Liveness: `GET http://abhyas.verma/health` (or `http://<host>:8460/health`)
- Readiness (checks SQLite + writable `/app/data`): `GET http://<host>:8460/ready`
