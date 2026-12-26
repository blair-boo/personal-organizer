import { createHash } from 'node:crypto';
import { createReadStream, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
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

const versaoDoPacote = (pacote: string): string => JSON.parse(readFileSync(new URL(`node_modules/${pacote}/package.json`, import.meta.url), 'utf8')).version;

/** A versão entra no caminho: atualizou a biblioteca, o aparelho busca os arquivos novos. */
const PASTA_DO_LEITOR = `leitor/${versaoDoPacote('tesseract.js')}-${versaoDoPacote('pdfjs-dist')}/`;

/** Arquivos que o leitor de documentos carrega pelo endereço, só quando ela toca em "Ler documento". */
const ARQUIVOS_DO_LEITOR: Record<string, string> = {
  'worker.min.js': 'tesseract.js/dist/worker.min.js',
  'nucleo.wasm.js': 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'por.traineddata.gz': '@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz',
  // Imagens que alguns PDFs usam e o navegador não abre sozinho (JPEG 2000 e JBIG2).
  'openjpeg.wasm': 'pdfjs-dist/wasm/openjpeg.wasm',
  'jbig2.wasm': 'pdfjs-dist/wasm/jbig2.wasm',
  'qcms_bg.wasm': 'pdfjs-dist/wasm/qcms_bg.wasm',
};

/**
 * Publica os arquivos do leitor junto do app: a leitura acontece no aparelho, sem baixar nada de outro
 * site e sem mandar o documento para lugar nenhum.
 */
function arquivosDoLeitor(): Plugin {
  const { resolve } = createRequire(import.meta.url);
  return {
    name: 'arquivos-do-leitor',
    generateBundle() {
      for (const [nome, origem] of Object.entries(ARQUIVOS_DO_LEITOR)) {
        this.emitFile({ type: 'asset', fileName: PASTA_DO_LEITOR + nome, source: readFileSync(resolve(origem)) });
      }
    },
    configureServer(servidor) {
      servidor.middlewares.use((req, res, seguir) => {
        const nome = req.url?.split('?')[0].split(PASTA_DO_LEITOR)[1];
        const origem = nome && ARQUIVOS_DO_LEITOR[nome];
        if (!origem) return seguir();
        res.setHeader('Content-Type', nome.endsWith('.js') ? 'text/javascript' : nome.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream');
        createReadStream(resolve(origem)).pipe(res);
      });
    },
  };
}

export default defineConfig(({ command, mode }) => ({
  // Hora do build, mostrada em Settings > App pra saber qual versão está rodando.
  define: { __BUILD_ISO__: JSON.stringify(new Date().toISOString()), __PASTA_DO_LEITOR__: JSON.stringify(PASTA_DO_LEITOR) },
  base: command === 'build' ? BASE_PATH : '/',
  plugins: [
    react(),
    arquivosDoLeitor(),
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
        // O leitor de documentos (cerca de 6 MB) segue a mesma ideia: baixa na primeira leitura de foto.
        globIgnores: ['**/assets/pdf-*.js', '**/assets/pdf.worker.min-*.mjs', '**/assets/ResumoGeralPage-*.js', '**/leitor/**'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/leitor/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'leitor-de-documentos',
              expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [200] },
            },
          },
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
