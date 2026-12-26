// A recommendation is shown only after the server has validated the full record.
export async function readEvents(stream, onEvent) {
  const reader = stream.getReader(),
    decoder = new TextDecoder()
  let pending = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      pending += decoder.decode(value, { stream: !done })
      const lines = pending.split(/\r?\n/)
      pending = done ? '' : lines.pop()
      if (pending.length > 65536) throw Error('response too long')
      for (const line of lines) {
        if(line.length>65536)throw Error('response too long')
        if (/^(event|id|retry):/.test(line)) continue
        const json = line.replace(/^data:\s*/, '').trim()
        if(json==='[DONE]'){await reader.cancel();return}
        if (!json || json.startsWith(':')) continue
        onEvent(JSON.parse(json))
      }
      if (done) return
    }
  } catch(error) {
    await reader.cancel().catch(()=>{})
    throw error
  } finally {
    reader.releaseLock()
  }
}
