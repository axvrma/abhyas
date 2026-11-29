# Portainer Setup Guide

1. On your homelab host, create persistent directories with UID `1001` ownership:
   ```bash
   sudo mkdir -p /opt/abhyas/data /opt/abhyas/backups
   sudo chown -R 1001:1001 /opt/abhyas/data /opt/abhyas/backups
   ```
2. Open **Portainer → Stacks → Add stack** and name it `abhyas`.
3. Paste the contents of `docker-compose.ghcr.yml` (or `docker-compose.yml` if building from local checkout).
4. Add Stack Environment Variables:
   - `SESSION_SECRET`: 64-character random hex string (`openssl rand -hex 32`)
   - `APP_ORIGIN`: `https://abhyas.axvrma.com` (or `http://abhyas.verma` for LAN-only)
   - `COOKIE_SECURE`: `true` when behind HTTPS Nginx Proxy Manager (`false` for plain HTTP LAN access)
   - `TRUST_PROXY`: `true`
   - `TZ`: `Asia/Kolkata`
   - `ABHYAS_HOST_PORT`: `8460`
5. Deploy the stack and verify container status shows **healthy**.
6. If Nginx Proxy Manager runs in another Docker network (e.g., `proxy_net`), attach `abhyas` to that shared external Docker network or point NPM to `<homelab-lan-ip>:8460`.
