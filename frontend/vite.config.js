import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Yalnızca geliştirme sunucusunda (vite / netlify dev) çalışır.
 * React'in hızlı yenileme kodu sayfaya SATIR İÇİ <script> olarak eklenir; sitenin güvenlik politikası (CSP: script-src 'self')
 * satır içi betikleri engellediği için `netlify dev`de sayfa bomboş kalıyordu. Bu eklenti o betikleri aynı adresten
 * sunulan ayrı dosyalara taşır; böylece yayındaki sıkı güvenlik kuralını gevşetmeden yerelde de çalışır.
 * Yayın derlemesini (npm run build) hiç etkilemez.
 */
function cspSafeDevInlineScripts() {
  const scripts = new Map();
  return {
    name: 'csp-safe-dev-inline-scripts',
    apply: 'serve',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        let i = 0;
        return html.replace(/<script type="module">([\s\S]*?)<\/script>/g, (_, code) => {
          const id = `/@satir-ici-${i++}.js`;
          scripts.set(id, code);
          return `<script type="module" src="${id}"></script>`;
        });
      },
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const code = scripts.get((req.url || '').split('?')[0]);
        if (code === undefined) return next();
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(code);
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), cspSafeDevInlineScripts()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
