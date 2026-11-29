import http from 'node:http';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TIMEOUT_MS = Number(process.env.RUNNER_TIMEOUT_MS || 4000);
const MAX_OUTPUT = 16 * 1024;

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  if (req.method !== 'POST' || req.url !== '/execute') {
    res.writeHead(404);
    res.end();
    return;
  }

  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 65536) req.destroy();
  });
  req.on('end', () => {
    try {
      const { language, code } = JSON.parse(body) as { language: string; code: string };
      const workDir = mkdtempSync(join(tmpdir(), 'abhyas-run-'));
      let cmd = 'node';
      let args: string[] = [];

      if (language === 'javascript') {
        const file = join(workDir, 'main.mjs');
        writeFileSync(file, code, 'utf8');
        args = ['--max-old-space-size=64', file];
      } else if (language === 'python') {
        const file = join(workDir, 'main.py');
        writeFileSync(file, code, 'utf8');
        cmd = 'python3';
        args = ['-I', file];
      } else {
        rmSync(workDir, { recursive: true, force: true });
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: `Unsupported runner language: ${language}` }));
        return;
      }

      execFile(
        cmd,
        args,
        {
          cwd: workDir,
          timeout: TIMEOUT_MS,
          maxBuffer: MAX_OUTPUT,
          env: { PATH: '/usr/local/bin:/usr/bin:/bin' },
        },
        (err, stdout, stderr) => {
          rmSync(workDir, { recursive: true, force: true });
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(
            JSON.stringify({
              exitCode: err ? 1 : 0,
              stdout: stdout.slice(0, MAX_OUTPUT),
              stderr: (stderr || (err ? err.message : '')).slice(0, MAX_OUTPUT),
            }),
          );
        },
      );
    } catch {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid request payload' }));
    }
  });
});

server.listen(8090, '0.0.0.0', () => {
  console.log('Abhyas isolated runner listening on :8090');
});
