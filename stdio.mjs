import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import assert from 'node:assert/strict'

// Single flight over a local child process. Never opens a socket.
export async function withServer(bin, config, options, run) {
  const p = spawn(process.execPath, [bin, '--config', config], {
    ...options, stdio: ['pipe','pipe','inherit']
  })
  const reader = createInterface({ input: p.stdout, crlfDelay: Infinity })
  const lines = reader[Symbol.asyncIterator]()
  let id = 0
  const send = packet => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...packet }) + '\n')
  async function rpc(method, params) {
    send({ method, params, id: ++id })
    const timer = setTimeout(() => p.kill(), 15000)
    try {
      for (;;) {
        const line = await lines.next()
        assert(!line.done, 'No response to ' + method)
        const reply = JSON.parse(line.value)
        if (!Object.hasOwn(reply, 'id')) continue
        assert.equal(reply.id, id)
        if (reply.error) throw Error(JSON.stringify(reply.error))
        return reply.result
      }
    } finally { clearTimeout(timer) }
  }
  try {
    await rpc('initialize', { protocolVersion:'2025-06-18', capabilities:{},
      clientInfo:{ name:'colour-minimums', version:'1.0.0' } })
    send({ method:'notifications/initialized' })
    return await run(async (name, args) => {
      const r = await rpc('tools/call', { name, arguments:args })
      if (r.isError) throw Error(r.content[0].text)
      return r.structuredContent ?? JSON.parse(r.content[0].text)
    })
  } finally {
    reader.close()
    p.stdin.end()
    p.kill()
  }
}
