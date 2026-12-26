import test from 'node:test'
import assert from 'node:assert/strict'
import { readEvents } from '../src/lib/stream.js'
test('Поток собирает полные события по границам строк', async () => {
  const stream = new ReadableStream({
    start(c) {
      for (const part of ['data: {"te', 'xt":"ok"}\n', 'data: [DONE]\n'])
        c.enqueue(new TextEncoder().encode(part))
      c.close()
    },
  })
  const events = []
  await readEvents(stream, (v) => events.push(v))
  assert.deepEqual(events, [{ text: 'ok' }])
})
