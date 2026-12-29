import { orsProxy } from './orsProxy.ts'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({mode,command,isPreview})=>{
  const demo=command==='build' || isPreview
  const env=demo?{}:loadEnv(mode,import.meta.dirname,'SUPABASE_')
  const url=env.SUPABASE_URL, key=env.SUPABASE_PUBLISHABLE_KEY
  if ((url || key) && (!/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key??'') ||
      !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$|^http:\/\/(localhost|127\.0\.0\.1):[0-9]+\/?$/.test(url??'')))
    throw Error('Set the Supabase project URL and a publishable key together.')
  return {
  base: demo?'/sidequest/':'/',
  define: {'import.meta.env.SQ_VERSION':JSON.stringify(process.env.GITHUB_SHA?.slice(0,7) || new Date().toISOString().slice(0,10)), 'import.meta.env.SQ_PUBLIC':JSON.stringify(url?{url,key}:null)},
  plugins: demo?[]:[orsProxy(import.meta.dirname)],
  server: { cors: false, host: 'localhost', fs: { allow: ['.', '../core'] } },
  preview: { host: 'localhost' },
  }
})
