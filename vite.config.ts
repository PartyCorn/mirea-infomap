import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';

/** dev: кнопка «Сохранить шаблон» в настройках пишет src/core/template.json на диск */
function projectTemplate() {
  return {
    name: 'project-template',
    configureServer(server: ViteDevServer) {
      server.middlewares.use('/__save-template', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        let body = '';
        req.on('data', (c) => { body += c; });
        req.on('end', () => {
          try {
            const file = resolve(process.cwd(), 'src/core/template.json');
            writeFileSync(file, JSON.stringify(JSON.parse(body), null, 2) + '\n', 'utf8');
            res.end('ok');
          } catch (e) { res.statusCode = 500; res.end(String(e)); }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), projectTemplate()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  build: { target: 'es2020', chunkSizeWarningLimit: 2000 },
});
