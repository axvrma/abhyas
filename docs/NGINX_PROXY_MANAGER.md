# Nginx Proxy Manager Configuration

## Proxy Host Settings

1. **Details tab**:
   - **Domain Names**: `abhyas.axvrma.com` (and optionally `abhyas.verma` for Pi-hole local DNS)
   - **Scheme**: `http`
   - **Forward Hostname / IP**: `abhyas` (if sharing a Docker network with NPM) or your homelab LAN/Tailscale IP
   - **Forward Port**: `8080` (container internal port when on shared Docker network) or `8460` (host-mapped port)
   - **Block Common Exploits**: Enabled
   - **Websockets Support**: Enabled
2. **SSL tab** (required for external `abhyas.axvrma.com`):
   - Request Let's Encrypt certificate (or Cloudflare DNS challenge for Tailscale/private DNS)
   - Enable **Force SSL** and **HTTP/2 Support**
3. **Advanced tab** (Upload size & timeouts for backups/PDF uploads):
   ```nginx
   client_max_body_size 50m;
   proxy_read_timeout 120s;
   proxy_send_timeout 120s;
   ```
4. **Access Policy**:
   - Prefer Tailscale or private LAN access via Pi-hole (`abhyas.verma`).
   - When exposed publicly at `abhyas.axvrma.com`, keep HTTPS enforced (`COOKIE_SECURE=true`, `TRUST_PROXY=true`) and rely on Abhyas Argon2id authentication (optionally layered with NPM Access Lists or Cloudflare Access).
