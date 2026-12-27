import { orsProxy } from './orsProxy.ts'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [orsProxy()],
  server: { cors: false, host: 'localhost', fs: { allow: ['.', '../core'] } },
  preview: { host: 'localhost' },
})
