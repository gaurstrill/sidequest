import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import type { Plugin } from 'vite'
import { failure, isPoint, lookup, plan, searchable, type Transport } from '../core/navigation.ts'
import { navigation } from '../core/navigation.config.ts'

export function orsProxy(): Plugin {
  return {
    name:'local-ors', apply:'serve',
    configureServer(server) {
      // This file is evaluated by Vite on the server, never imported by the app.
      let key: string | undefined
      try { key = parseEnv(readFileSync(server.config.root+'/.env.local','utf8')).ORS_API_KEY?.trim() }
      catch { /* A missing local key disables only route planning. */ }
      server.middlewares.use('/api/navigation', async (req,res) => {
        function finish(status:number, value:unknown) {
          if (res.destroyed) return
          res.setHeader('Content-Type','application/json')
          res.setHeader('Cache-Control','no-store')
          const json = JSON.stringify(value)
          if (key && json.includes(key)) { res.statusCode=502; res.end('{}'); return }
          res.statusCode=status
          res.end(json)
        }
        if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json' ||
            !/^localhost(:\d+)?$/.test(req.headers.host ?? '') ||
            req.headers.origin !== 'http://' + req.headers.host) return finish(403,{})
        if (!key) return finish(503,{message:failure(503)})
        const controller = new AbortController()
        res.once('close',()=>controller.abort())
        const timeout = setTimeout(()=>controller.abort(),navigation.requestTimeoutMs)
        const send: Transport = async (path,body) => {
          const upstream = await fetch('https://api.openrouteservice.org'+path,{
            method:body?'POST':'GET', redirect:'error', signal:controller.signal,
            headers:{Authorization:key!, 'Content-Type':'application/json'},
            body:body ? JSON.stringify(body) : undefined,
          })
          const data = await upstream.json().catch(()=>({}))
          return {status:upstream.status,data}
        }
        try {
          let raw = ''
          for await (const part of req) {
            raw += part
            if (raw.length > 4096) return finish(413,{})
          }
          const {start,end,mode,text} = JSON.parse(raw)
          if (!isPoint(start)) return finish(400,{})
          const result = req.url === '/search' && typeof text === 'string' && searchable(text)
            ? await lookup(send,text,start)
            : req.url === '/routes' && isPoint(end) && typeof mode === 'string' && Object.hasOwn(navigation.profiles,mode)
              ? await plan(send,start,end,mode as keyof typeof navigation.profiles) : undefined
          if (!result) return finish(400,{})
          finish(result.status,result)
        } catch {
          const status = controller.signal.aborted ? 504 : 502
          finish(status,{message:failure(status)})
        } finally { clearTimeout(timeout) }
      })
    },
  }
}
