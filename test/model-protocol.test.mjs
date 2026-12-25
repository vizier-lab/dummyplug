import assert from 'node:assert/strict';
import test from 'node:test';

import { completionResponse, streamChunks } from '../src/protocol.mjs';

const tools = [{ type: 'function', function: { name: 'echo', description: 'Echo', parameters: {} } }];
const ask = (content, extra = {}, earlier = []) =>
  completionResponse({ model: 'dummyplug', messages: [...earlier, { role: 'user', content }], tools, ...extra });
const reply = (...args) => ask(...args).choices[0].message;

test('which-model says what the request asked for', () => {
  assert.equal(reply('which-model').content, 'model=dummyplug effort=default');
  assert.equal(reply('which-model', { model: 'x', reasoning_effort: 'low' }).content, 'model=x effort=low');
});

test('reason answers with its text as the reasoning', () => {
  const message = reply('reason first thought');
  assert.equal(message.content, 'ok');
  assert.equal(message.reasoning_content, 'first thought');
});

test('reason above a tool request makes the call', () => {
  const completion = ask('reason second thought\n{"tool":"echo","arguments":{"a":1}}');
  const { message, finish_reason: finish } = completion.choices[0];
  assert.equal(finish, 'tool_calls');
  assert.equal(message.reasoning_content, 'second thought');
  assert.equal(message.tool_calls[0].function.name, 'echo');
});

test('what-reasoning lists the reasoning that came back', () => {
  assert.equal(reply('what-reasoning').content, '(none)');
  const earlier = [
    { role: 'user', content: 'a' },
    { role: 'assistant', content: 'ok', reasoning_content: 'one' },
    { role: 'assistant', content: 'plain' },
    { role: 'assistant', content: 'ok', reasoning_content: 'two' },
  ];
  assert.equal(reply('what-reasoning', {}, earlier).content, 'one\ntwo');
});

test('a streamed answer sends its reasoning first', () => {
  const deltas = streamChunks(ask('reason why')).map((chunk) => chunk.choices[0].delta);
  const at = (key) => deltas.findIndex((delta) => Object.hasOwn(delta, key));
  assert.equal(deltas[at('reasoning_content')].reasoning_content, 'why');
  assert.ok(at('reasoning_content') < at('content'));
});
