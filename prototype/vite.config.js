import { defineConfig } from 'vite'

export default defineConfig({
  server: { host: 'localhost', fs: { allow: ['.', '../core'] } },
  preview: { host: 'localhost' },
})
