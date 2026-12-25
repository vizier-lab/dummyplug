// vizier spec 085: §10, what a reflection or a dream is answered with.
import assert from 'node:assert/strict';
import test from 'node:test';
import { complete, completionDelay } from '../src/protocol.mjs';
import { functionTool } from './helpers.mjs';

const block = (name, body) => ({ role: 'user', content: `keep this\n\`\`\`${name}\n${body}\n\`\`\`` });
const reflect = { role: 'user', content: '# Reflection\n\nNobody is waiting.' };
const dream = { role: 'user', content: '# Dream\n\nThe entries.' };
const call = { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'echo', arguments: '{}' } }] };
const result = { role: 'tool', tool_call_id: 'c1', content: 'ok' };

test('without a block there is nothing to record', () => {
  for (const instruction of [reflect, dream]) {
    const reply = complete([{ role: 'user', content: 'hello' }, instruction], [functionTool()]);
    assert.equal(reply.content, 'Nothing to record.');
    assert.equal(reply.tool_calls, undefined);
  }
  // Even after a chat that ran a tool.
  const reply = complete([{ role: 'user', content: '{"tool":"echo"}' }, call, result, { role: 'assistant', content: 'done' }, reflect], [functionTool()]);
  assert.equal(reply.content, 'Nothing to record.');
});

test('the newest block of its own name is run, and `say` ends the pass', () => {
  const messages = [
    { role: 'system', content: '```on_dream\n{"say":"for a dream"}\n```' },
    block('on_reflection', '{"tool":"echo","arguments":{"text":"old"}}'),
    block('on_reflection', '{"tool":"echo","arguments":{"text":"new"},"say":"Learned:\\n- it"}'),
    reflect,
  ];
  const reply = complete(messages, [functionTool()]);
  assert.equal(reply.content, null);
  assert.deepEqual(JSON.parse(reply.tool_calls[0].function.arguments), { text: 'new' });
  assert.equal(complete([...messages, call, result], [functionTool()]).content, 'Learned:\n- it');

  assert.equal(complete([messages[0], dream], [functionTool()]).content, 'for a dream');
});

test('a block without `say` ends with nothing to record', () => {
  const messages = [block('on_reflection', '{"tool":"echo","arguments":{}}'), reflect, call, result];
  assert.equal(complete(messages, [functionTool()]).content, 'Nothing to record.');
});

test('a tool the pass is not offered is refused by name', () => {
  const reply = complete([block('on_reflection', '{"tool":"shell"}'), reflect], [functionTool()]);
  assert.match(reply.content, /^Unknown tool `shell`/u);
});

test('delay_ms of the block delays the first answer only', () => {
  const messages = [block('on_reflection', '{"say":"late","delay_ms":900}'), reflect];
  assert.equal(completionDelay({ messages }), 900);
  assert.equal(complete(messages, []).content, 'late');
  assert.equal(completionDelay({ messages: [...messages, call, result] }), 0);
});

test('say_delay_ms delays the answer that follows the tool', () => {
  const messages = [block('on_reflection', '{"tool":"echo","arguments":{},"say_delay_ms":700}'), reflect];
  assert.equal(completionDelay({ messages }), 0);
  assert.equal(completionDelay({ messages: [...messages, call, result] }), 700);
});

test('a block in an ordinary chat changes nothing there', () => {
  const reply = complete([block('on_reflection', '{"tool":"echo"}')], [functionTool()]);
  assert.equal(reply.tool_calls, undefined);
});
