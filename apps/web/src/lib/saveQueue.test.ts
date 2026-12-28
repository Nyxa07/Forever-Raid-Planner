import { describe, expect, it } from 'vitest';
import { createSaveQueue, type SaveState } from './saveQueue.ts';

type Value = { name: string };
const [a, b, c] = [{ name: 'a' }, { name: 'b' }, { name: 'c' }] as const;
const conflict = new Error('périmé');

/** File dont chaque envoi reste en attente jusqu'à ce que le test y réponde. */
function setup() {
  const sent: { value: Value; version: number; reply: PromiseWithResolvers<number> }[] = [];
  const states: SaveState<Value>[] = [];
  const queue = createSaveQueue<Value>({
    send: (value, version) => {
      const reply = Promise.withResolvers<number>();
      sent.push({ value, version, reply });
      return reply.promise;
    },
    isConflict: (error) => error === conflict,
    onChange: (state) => states.push(state),
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  return {
    queue,
    calls: () => sent.map(({ value, version }) => [value.name, version]),
    state: () => states.at(-1),
    async resolve(version: number) {
      sent.at(-1)?.reply.resolve(version);
      await settle();
    },
    async reject(error: Error) {
      sent.at(-1)?.reply.reject(error);
      await settle();
    },
  };
}

describe('createSaveQueue', () => {
  it('envoie aussitôt, puis annonce que tout est enregistré', async () => {
    const t = setup();
    t.queue.push(a, 3);
    expect(t.calls()).toEqual([['a', 3]]);
    expect(t.state()).toEqual({ status: 'saving', draft: a });
    await t.resolve(4);
    expect(t.state()).toEqual({ status: 'saved' });
  });

  it("n'a qu'un envoi en cours, puis envoie le dernier état avec la version reçue", async () => {
    const t = setup();
    t.queue.push(a, 3);
    t.queue.push(b, 3);
    t.queue.push(c, 3);
    expect(t.calls()).toEqual([['a', 3]]);
    expect(t.state()).toEqual({ status: 'saving', draft: c });
    await t.resolve(4);
    expect(t.calls()).toEqual([
      ['a', 3],
      ['c', 4],
    ]);
    expect(t.state()).toEqual({ status: 'saving', draft: c });
    await t.resolve(5);
    expect(t.state()).toEqual({ status: 'saved' });
  });

  it('repart de la version affichée une fois tout enregistré', async () => {
    const t = setup();
    t.queue.push(a, 3);
    await t.resolve(4);
    t.queue.push(b, 9);
    expect(t.calls().at(-1)).toEqual(['b', 9]);
  });

  it('garde le dernier état après un échec et le renvoie à la demande', async () => {
    const t = setup();
    t.queue.push(a, 3);
    t.queue.push(b, 3);
    await t.reject(new Error('Serveur injoignable'));
    expect(t.state()).toEqual({ status: 'failed', draft: b, message: 'Serveur injoignable' });
    t.queue.retry();
    expect(t.calls().at(-1)).toEqual(['b', 3]);
    await t.resolve(4);
    expect(t.state()).toEqual({ status: 'saved' });
  });

  it("garde sa version d'origine après un échec, même si l'écran en a reçu une plus récente", async () => {
    const t = setup();
    t.queue.push(a, 3);
    await t.reject(new Error('Serveur injoignable'));
    t.queue.push(b, 8);
    expect(t.calls().at(-1)).toEqual(['b', 3]);
  });

  it('abandonne les changements en attente sur un conflit', async () => {
    const t = setup();
    t.queue.push(a, 3);
    t.queue.push(b, 3);
    await t.reject(conflict);
    expect(t.state()).toEqual({ status: 'conflict' });
    t.queue.retry();
    expect(t.calls()).toHaveLength(1);
    t.queue.push(c, 7);
    expect(t.calls().at(-1)).toEqual(['c', 7]);
  });

  it('fait attendre la fin de l’envoi, et dit si tout est enregistré', async () => {
    const t = setup();
    expect(await t.queue.settled()).toBe(true);
    t.queue.push(a, 3);
    const saved = t.queue.settled();
    t.queue.push(b, 3);
    await t.resolve(4);
    await t.resolve(5);
    expect(await saved).toBe(true);
    expect(t.calls()).toHaveLength(2);

    t.queue.push(c, 5);
    const failed = t.queue.settled();
    await t.reject(new Error('Serveur injoignable'));
    expect(await failed).toBe(false);
    expect(await t.queue.settled()).toBe(false);
  });

  it('annonce un conflit à qui attendait, puis l’oublie', async () => {
    const t = setup();
    t.queue.push(a, 3);
    const waiting = t.queue.settled();
    await t.reject(conflict);
    expect(await waiting).toBe(false);
    expect(t.state()).toEqual({ status: 'conflict' });
    expect(await t.queue.settled()).toBe(true);
    expect(t.state()).toEqual({ status: 'saved' });
  });
});
