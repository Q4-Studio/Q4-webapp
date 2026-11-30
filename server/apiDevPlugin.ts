import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

/**
 * In `npm run dev` Vite non esegue le Vercel Functions della cartella api/:
 * questo middleware inoltra POST /api/lead allo stesso handler usato in
 * produzione (api/lead.ts), così i form funzionano anche in locale. Senza
 * webhook configurato in .env.local l'handler simula l'invio.
 */
export function apiDevPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'q4-api-dev',
    apply: 'serve',
    configureServer(server) {
      for (const key of ['CONTACT_WEBHOOK_URL', 'SUPPORT_WEBHOOK_URL', 'VITE_WEBHOOK_URL', 'VITE_APP_SUPPORT_WEBHOOK_URL']) {
        if (env[key] && !process.env[key]) process.env[key] = env[key];
      }

      server.middlewares.use('/api/lead', async (req: IncomingMessage, res: ServerResponse) => {
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk as Buffer);
          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (typeof value === 'string') headers.set(key, value);
          }
          const request = new Request(`http://${req.headers.host}/api/lead`, {
            method: req.method,
            headers,
            body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
          });

          const mod = (await server.ssrLoadModule('/api/lead.ts')) as { POST: (r: Request) => Promise<Response> };
          const response = req.method === 'POST' ? await mod.POST(request) : new Response(null, { status: 405 });

          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          server.config.logger.error(`[api/lead] ${String(error)}`);
          res.statusCode = 500;
          res.end();
        }
      });
    },
  };
}
