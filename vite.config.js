import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import offer from './offer.json' with { type: 'json' };
const PAGES = ['index', 'make', 'paid', 'order', 'privacy', 'terms', 'refunds', 'contact', 'print-whatsapp-chat', 'whatsapp-chat-to-pdf', 'how-to-export-whatsapp-chat', 'whatsapp-chat-book-gift', 'whatsapp-chat-ka-print-kaise-nikale', '404'];
export default defineConfig({
  plugins: [react(), { name: 'site-name', transformIndexHtml: (html) => html.replaceAll('%NAME%', offer.name) }], worker: { format: 'es' }, optimizeDeps: { exclude: ['harfbuzzjs'] },
  build: { target: 'es2022', rolldownOptions: { input: Object.fromEntries(PAGES.map((p) => [p, `${p}.html`])) } },
  server: { proxy: { '/api': 'http://127.0.0.1:4180', '/pay': 'http://127.0.0.1:4180' } },
});
