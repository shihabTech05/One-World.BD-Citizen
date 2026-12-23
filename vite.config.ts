import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { prepareEntryHtml } from './scripts/entry-html.ts';
import type { IncomingMessage, ServerResponse } from 'http';
import {defineConfig, loadEnv, type Plugin} from 'vite';

interface DevSandboxCookieSession {
  sessionId: string;
  accessToken: string;
  expiresAt: string;
  authMode?: string;
  authTransport?: string;
  revoked?: boolean;
  user: Record<string, unknown>;
}

const DEV_SESSION_COOKIE_NAME = 'owbd_dev_sid';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const parsed: Record<string, string> = {};
  if (!cookieHeader) return parsed;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      parsed[k] = decodeURIComponent(v);
    }
  }
  return parsed;
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += String(chunk);
    });
    req.on('end', () => {
      try {
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

/**
 * Strictly dev-only (`apply: 'serve'`) HttpOnly cookie session bridge so browser reloads
 * and direct protected route visits restore the synthetic dev-sandbox session without
 * storing bearer tokens or passwords in localStorage/sessionStorage.
 * Completely excluded from production `vite build` bundles.
 */
function devSandboxSessionBridgePlugin(): Plugin {
  const store = new Map<string, DevSandboxCookieSession>();
  return {
    name: 'dev-sandbox-httponly-session-bridge',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev_sandbox/session', async (req, res) => {
        const method = (req.method ?? 'GET').toUpperCase();
        const cookies = parseCookies(req.headers.cookie);
        const sid = cookies[DEV_SESSION_COOKIE_NAME];

        if (method === 'GET') {
          if (!sid || !store.has(sid)) {
            sendJson(res, 200, { authenticated: false, session: null });
            return;
          }
          const entry = store.get(sid)!;
          if (entry.revoked) {
            store.delete(sid);
            res.setHeader(
              'Set-Cookie',
              `${DEV_SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
            );
            sendJson(res, 200, {
              authenticated: false,
              reason: 'REVOKED',
              session: null,
            });
            return;
          }
          if (Date.parse(entry.expiresAt) <= Date.now()) {
            store.delete(sid);
            res.setHeader(
              'Set-Cookie',
              `${DEV_SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
            );
            sendJson(res, 200, {
              authenticated: false,
              reason: 'EXPIRED',
              session: null,
            });
            return;
          }
          sendJson(res, 200, {
            authenticated: true,
            session: { ...entry, restoredFromCookie: true },
          });
          return;
        }

        if (method === 'POST') {
          const body = await readJsonBody(req);
          if (body.action === 'revoke') {
            if (sid && store.has(sid)) {
              const existing = store.get(sid)!;
              store.set(sid, { ...existing, revoked: true });
            }
            sendJson(res, 200, { revoked: true });
            return;
          }
          if (!body.accessToken || !body.user || !body.expiresAt || !body.sessionId) {
            sendJson(res, 400, { code: 'VALIDATION_ERROR', message: 'Invalid session payload.' });
            return;
          }
          const newSid = crypto.randomBytes(24).toString('hex');
          store.set(newSid, {
            sessionId: String(body.sessionId),
            accessToken: String(body.accessToken),
            expiresAt: String(body.expiresAt),
            ...(typeof body.authMode === 'string' ? { authMode: body.authMode } : {}),
            ...(typeof body.authTransport === 'string' ? { authTransport: body.authTransport } : {}),
            user: body.user as Record<string, unknown>,
          });
          res.setHeader(
            'Set-Cookie',
            `${DEV_SESSION_COOKIE_NAME}=${encodeURIComponent(newSid)}; HttpOnly; SameSite=Lax; Path=/`
          );
          sendJson(res, 200, { stored: true });
          return;
        }

        if (method === 'DELETE') {
          if (sid) {
            store.delete(sid);
          }
          res.setHeader(
            'Set-Cookie',
            `${DEV_SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
          );
          sendJson(res, 200, { cleared: true });
          return;
        }

        sendJson(res, 405, { code: 'METHOD_NOT_ALLOWED', message: 'Unsupported method.' });
      });
    },
  };
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const enableDevSessionBridge =
    command === 'serve' && mode !== 'production' &&
    !env.VITE_API_BASE_URL?.trim() &&
    env.VITE_ENABLE_DEV_SANDBOX !== 'false';

  return {
    base: env.VITE_PUBLIC_BASE || '/',
    define: {
      __OWBD_DEV_SESSION_BRIDGE__: JSON.stringify(enableDevSessionBridge),
    },
    plugins: [
      {
        name: 'owbd-vite-entry',
        transformIndexHtml: { order: 'pre', handler: prepareEntryHtml },
      },
      react(),
      tailwindcss(),
      ...(enableDevSessionBridge ? [devSandboxSessionBridgePlugin()] : []),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const indexPath = path.join(distDir, 'index.html');
          if (fs.existsSync(indexPath)) {
            fs.copyFileSync(indexPath, path.join(distDir, '404.html'));
            // Serve existing static routes directly on GitHub Pages; dynamic case routes retain the SPA fallback.
            for (const route of ["wellbeing","guidance","auth/login","auth/register","auth/recovery","auth/activate","portal","portal/individual","portal/company","portal/company/roster","portal/applications","portal/applications/new","portal/reports","portal/notifications","portal/profile"]) {
              const routeDir = path.join(distDir, route);
              fs.mkdirSync(routeDir, { recursive: true });
              fs.copyFileSync(indexPath, path.join(routeDir, 'index.html'));
            }
            fs.writeFileSync(path.join(distDir, '.nojekyll'), '');
            const releaseChannel =
              process.env.VITE_RELEASE_CHANNEL === 'certified-production'
                ? 'certified-production'
                : 'preview';
            const certifiedRelease =
              releaseChannel === 'certified-production' &&
              process.env.OWBD_RELEASE_GATE_ACCEPTED === 'true';
            fs.writeFileSync(
              path.join(distDir, 'release.json'),
              JSON.stringify(
                {
                  app: 'One-World.BD-Citizen',
                  version: 'R3.2.2',
                  revision: 'B01-V1.6',
                  releaseChannel,
                  certifiedRelease,
                  commit: process.env.GITHUB_SHA || 'local',
                  builtAt: new Date().toISOString(),
                },
                null,
                2
              )
            );
          }

          // Mandatory build-time public deployment security audit (Fix 01)
          const walkDist = (dir: string): string[] => {
            const files: string[] = [];
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
              const full = path.join(dir, entry.name);
              if (entry.isDirectory()) {
                if (entry.name.toLowerCase() === 'aistudio') {
                  throw new Error(`Public deployment security violation: forbidden directory in dist/: ${full}`);
                }
                files.push(...walkDist(full));
              } else {
                files.push(full);
              }
            }
            return files;
          };

          const forbiddenFilePatterns = [/ledger/i, /\.sql$/i, /\.bundle$/i, /aistudio/i];
          const forbiddenContentPatterns = [
            /sb_secret_[A-Za-z0-9_-]{6,}/i,
            /dev-synthetic-pass/i,
            /ariful\.islam@example\.test/i,
            /rep@dhakatalent\.example\.test/i,
            /nabila\.rahman@example\.test/i,
            /\/__dev_sandbox\/session/i,
          ];
          for (const filePath of walkDist(distDir)) {
            const rel = path.relative(distDir, filePath);
            for (const fp of forbiddenFilePatterns) {
              if (fp.test(rel)) {
                throw new Error(`Public deployment security violation: forbidden file in dist/: ${rel}`);
              }
            }
            if (/\.(js|mjs|html|json|txt|css)$/i.test(filePath)) {
              const text = fs.readFileSync(filePath, 'utf8');
              for (const cp of forbiddenContentPatterns) {
                if (cp.test(text)) {
                  throw new Error(
                    `Public deployment security violation: forbidden internal/sandbox token (${cp}) found in dist/${rel}`
                  );
                }
              }
            }
          }
        },
      },
    ],
    // Explicit entry scan keeps dependency optimization intact with the inert source HTML.
    optimizeDeps: { entries: ['src/main.tsx', 'src/features/**/*.tsx'] },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
