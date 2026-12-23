// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  // Netlify sets URL to the site's primary domain while building, so canonical
  // and social-preview links are right without hard-coding a domain here.
  site: process.env.URL || undefined,
  output: 'static',
  compressHTML: true,
  build: { inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
});
