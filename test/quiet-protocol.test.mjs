// `quiet` on a tool request: the turn ends with no text after the tool ran.
import assert from 'node:assert/strict';
import test from 'node:test';
import { complete, completionResponse, streamChunks } from '../src/protocol.mjs';
import { functionTool } from './helpers.mjs';

const call = { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'echo', arguments: '{}' } }] };
const result = { role: 'tool', tool_call_id: 'c1', content: 'done' };
const answering = (text) => [{ role: 'user', content: text }, call, result];

test('a quiet request still calls its tool, then answers with no text', () => {
  const first = complete([{ role: 'user', content: '{"tool":"echo","quiet":true}' }], [functionTool()]);
  assert.equal(first.tool_calls.length, 1);
  assert.deepEqual(complete(answering('{"tool":"echo","quiet":true}'), [functionTool()]), { role: 'assistant', content: '' });
});

test('without quiet the result is echoed', () => {
  assert.match(complete(answering('{"tool":"echo"}'), [functionTool()]).content, /Tool result/u);
});

test('the empty answer streams as empty content with a stop', () => {
  const chunks = streamChunks(completionResponse({ model: 'm', messages: answering('{"tool":"echo","quiet":true}'), tools: [functionTool()] }));
  assert.equal(chunks.at(-1).choices[0].finish_reason, 'stop');
  assert.equal(chunks[1].choices[0].delta.content, '');
});

test('quiet must be a boolean', () => {
  const reply = complete([{ role: 'user', content: '{"tool":"echo","quiet":"yes"}' }], [functionTool()]);
  assert.match(reply.content, /^Invalid tool request: `quiet` must be a boolean/u);
});
