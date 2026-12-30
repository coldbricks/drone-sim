// Who asked what, and what happens when an answer is an error.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Desk } from '../src/desk.js';

const worker = () => ({ sent: [], postMessage(m) { this.sent.push(m); } });

test('every answer finds the one who asked', async () => {
  const d = new Desk(), w = worker(), a = d.ask(w, { do: 'cook', kind: 'house' }), b = d.ask(w, { do: 'cook', kind: 'barn' });
  assert.deepEqual(w.sent.map(({ ask, ...m }) => m), [{ do: 'cook', kind: 'house' }, { do: 'cook', kind: 'barn' }]);
  assert.ok(d.hear({ ask: w.sent[1].ask, cooked: 'the barn' }));
  assert.ok(d.hear({ ask: w.sent[0].ask, cooked: 'the house' }));
  assert.deepEqual([(await a).cooked, (await b).cooked], ['the house', 'the barn']);
  assert.ok(d.hear({ tick: true }), 'nobody asked for that one, and it is fine all the same');
});

test('a house that cannot be made costs only that house', async () => {
  let over = 0;
  const d = new Desk(() => { over++; }), w = worker(), odd = d.ask(w, { do: 'cook', kind: 'odd' }), next = d.ask(w, { do: 'cook', kind: 'house' });
  assert.equal(d.hear({ ask: w.sent[0].ask, error: 'its outline crosses itself' }), false);
  await assert.rejects(odd, /crosses itself/);
  assert.equal(d.failed, null);
  d.hear({ ask: w.sent[1].ask, cooked: 1 });
  assert.equal((await next).cooked, 1);
  assert.equal(over, 0);
});

test('one step that goes wrong is an accident, three in a row are not', () => {
  const said = [], d = new Desk((why) => said.push(why)), bad = { tick: true, error: 'the buffer is gone' };
  d.hear(bad);
  d.hear(bad);
  d.hear({ tick: true });
  d.hear(bad);
  d.hear(bad);
  assert.equal(d.failed, null);
  d.hear(bad);
  assert.equal(d.failed, 'the buffer is gone');
  assert.deepEqual(said, ['the buffer is gone']);
});

test('when the graphics card is gone nobody waits for it anymore, and it is said once', async () => {
  const said = [], d = new Desk((why) => said.push(why)), w = worker(), waits = [d.ask(w, { do: 'lift' }), d.ask(w, { do: 'cook' })];
  d.hear({ ask: 99, error: 'the graphics driver restarted', fatal: true });
  for (const p of waits) await assert.rejects(p, /restarted/);
  await assert.rejects(d.ask(w, { do: 'cook' }), /restarted/);
  assert.equal(w.sent.length, 2, 'and nobody is asked anymore');
  d.fail('something else');
  assert.deepEqual(said, ['the graphics driver restarted']);
});
