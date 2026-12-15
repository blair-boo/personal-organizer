import { createHash } from 'node:crypto';
import { defineConfig } from 'vitest/config';
import { loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Nome do repositório no GitHub Pages: https://<usuario>.github.io/personal-organizer/
const BASE_PATH = '/personal-organizer/';

// Duplicado de propósito: este config não importa código de `src` (roda fora do
// bundle da app). Manter em sincronia com src/config.ts.
const APP_NAME = 'Personal Organizer';

/**
 * Content Security Policy do app publicado (só no build: o modo dev injeta scripts inline do Vite).
 * Limita de onde o navegador aceita carregar script e para onde o app pode mandar dados: o próprio
 * app, o Supabase do projeto e o Google (login e Drive da exportação de planilha). O script inline
 * do index.html (tema antes do 1º paint) entra pelo hash, calculado aqui a cada build.
 * GitHub Pages não deixa configurar cabeçalho HTTP, por isso vai como <meta>.
 */
function politicaDeSeguranca(urlSupabase: string): Plugin {
  const supabase = urlSupabase ? new URL(urlSupabase).origin : 'https://*.supabase.co';
  return {
    name: 'politica-de-seguranca',
    apply: 'build',
    transformIndexHtml(html) {
      const hashes = [...html.matchAll(/<script\s*>([\s\S]*?)<\/script[^>]*>/gi)].map(
        ([, codigo]) => `'sha256-${createHash('sha256').update(codigo).digest('base64')}'`
      );
      const google = 'https://accounts.google.com https://apis.google.com';
      const diretivas = [
        "default-src 'self'",
        `script-src 'self' 'wasm-unsafe-eval' ${hashes.join(' ')} ${google} https://www.gstatic.com`,
        "style-src 'self' 'unsafe-inline'",
        `img-src 'self' data: blob: ${supabase} https://*.googleusercontent.com https://www.gstatic.com`,
        `connect-src 'self' ${supabase} https://accounts.google.com https://www.googleapis.com https://content.googleapis.com`,
        'frame-src https://accounts.google.com https://docs.google.com https://drive.google.com https://content.googleapis.com',
        "worker-src 'self' blob:",
        "font-src 'self' data:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ];
      const meta = `<meta http-equiv="Content-Security-Policy" content="${diretivas.join('; ')}" />`;
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    ${meta}`);
    },
  };
}

export default defineConfig(({ command, mode }) => ({
  // Hora do build, mostrada em Settings > App pra saber qual versão está rodando.
  define: { __BUILD_ISO__: JSON.stringify(new Date().toISOString()) },
  base: command === 'build' ? BASE_PATH : '/',
  plugins: [
    react(),
    politicaDeSeguranca(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL ?? ''),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon-32.png'],
      manifest: {
        name: APP_NAME,
        short_name: APP_NAME,
        description: 'Organizador pessoal de finanças e apartamento',
        theme_color: '#0f2865',
        background_color: '#0f2865',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // wasm: leitor e gerador de rMQR (Storage) precisam abrir sem internet.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,wasm}'],
        // pdfjs-dist (chunk + worker) só é baixado quando ela realmente importa um
        // PDF — sem isso o precache inicial do PWA baixaria +1MB pra quem nunca
        // usa a importação financeira. Fica disponível via rede normal na primeira
        // vez que um PDF é lido; a regra CacheFirst abaixo cacheia depois disso.
        globIgnores: ['**/assets/pdf-*.js', '**/assets/pdf.worker.min-*.mjs', '**/assets/ResumoGeralPage-*.js'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\/assets\/pdf(\.worker\.min)?-.*\.(js|mjs)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'pdfjs-chunk-cache',
              expiration: { maxEntries: 2, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          // Respostas da API (/rest/v1/) e arquivos privados (Storage autenticado e URLs
          // assinadas) NÃO ficam no cache do service worker: dados pessoais guardados
          // ali não seriam apagados ao sair da conta nem por "Apagar dados offline".
          // O offline de Apartamento e Documentos tem cache próprio (IndexedDB e
          // Cache Storage "arquivos-offline"), apagado nesses dois casos.
          {
            // Só os ícones públicos do bucket "icones" (URL estável), pra aparecerem offline.
            // Só guarda resposta 200 (com CORS): uma resposta "opaca" (status 0, de <img> sem crossorigin)
            // não serve para mask-image, e o ícone mascarado que a recebesse do cache ficava invisível.
            // O nome "-v2" abandona o cache antigo, que pode ter respostas opacas.
            urlPattern: ({ url }) => url.pathname.includes('/storage/v1/object/public/'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'storage-cache-v2',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
}));
