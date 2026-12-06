import type { UserConfig } from 'vite';

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;

export default {
  base: './',
  plugins: [{
    name: 'absolute-social-image',
    transformIndexHtml(html: string) {
      const host = env?.VERCEL_PROJECT_PRODUCTION_URL ?? env?.VERCEL_URL;
      if (!host || !/^[a-z0-9.-]+$/i.test(host)) return html;
      return html.replace('content="/og-cover.png"', 'content="https://' + host + '/og-cover.png"');
    },
  }],
} satisfies UserConfig;
