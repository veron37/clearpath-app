import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { authorizeFoodLookup, lookupFoodNutrition } from './lib/geminiFood';

function localFoodLookupPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'local-food-lookup-api',
    configureServer(server) {
      server.middlewares.use('/api/food-lookup', (req, res, next) => {
        if (req.method !== 'POST') {
          next();
          return;
        }
        let rawBody = '';
        req.on('data', (chunk) => {
          rawBody += String(chunk);
        });
        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json');
          try {
            const authHeader =
              typeof req.headers.authorization === 'string'
                ? req.headers.authorization
                : undefined;
            const authCheck = await authorizeFoodLookup({
              authHeader,
              clientIp: req.socket.remoteAddress ?? 'local',
              supabaseUrl: env.VITE_SUPABASE_URL,
              supabaseAnonKey: env.VITE_SUPABASE_ANON_KEY,
            });
            if (!authCheck.ok) {
              res.statusCode = authCheck.status;
              res.end(JSON.stringify({ error: authCheck.error }));
              return;
            }

            const parsed = JSON.parse(rawBody || '{}') as { query?: string };
            const result = await lookupFoodNutrition(
              parsed.query ?? '',
              env.GEMINI_API_KEY ?? ''
            );
            res.statusCode = 200;
            res.end(JSON.stringify(result));
          } catch (err) {
            res.statusCode = 400;
            res.end(
              JSON.stringify({
                error:
                  err instanceof Error
                    ? err.message
                    : 'Unable to estimate nutrition.',
              })
            );
          }
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), localFoodLookupPlugin(env)],
    server: {
      host: true,
      port: 5173,
    },
  };
});
