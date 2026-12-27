import { describe, expect, it } from 'vitest';
import { setupRaid } from './helpers.ts';

async function setupManagers() {
  const ctx = await setupRaid();
  const player = await ctx.join(2);
  const manage = (method: 'PUT' | 'DELETE', userId: number, by = ctx.owner) =>
    by.call(method, `${ctx.url}/managers/${userId}`);
  const ownerId = (await ctx.read(ctx.owner)).managers[0]?.userId ?? 0;
  return { ...ctx, player, manage, ownerId };
}

describe('gestionnaires', () => {
  it('laisse le propriétaire nommer un inscrit, qui gère alors le raid, puis le retirer', async () => {
    const { manage, ownerId, player, read, url } = await setupManagers();
    for (const _ of ['premier', 'second']) {
      const named = await manage('PUT', player.userId);
      expect(named.json().managers).toEqual([
        { userId: ownerId, name: 'Joueur1', isOwner: true },
        { userId: player.userId, name: 'Joueur2', isOwner: false },
      ]);
    }
    expect(await read(player)).toMatchObject({
      isManager: true,
      isOwner: false,
      roster: { version: 0 },
    });
    expect((await player.call('PATCH', url, { title: 'Géré à deux' })).statusCode).toBe(200);
    // Se désinscrire ne retire pas la gestion : le raid reste dans sa liste.
    await player.call('DELETE', `${url}/signup`);
    expect((await player.call('GET', '/api/raids')).json()).toMatchObject([
      { title: 'Géré à deux', isManager: true, myAttendance: null },
    ]);

    expect((await manage('DELETE', player.userId)).json().managers).toHaveLength(1);
    expect(await read(player)).toMatchObject({ isManager: false, roster: null });
  });

  it('laisse un gestionnaire quitter la gestion, mais pas toucher aux autres', async () => {
    const { join, manage, ownerId, player } = await setupManagers();
    const other = await join(3);
    await manage('PUT', player.userId);
    await manage('PUT', other.userId);

    for (const res of [
      await manage('PUT', other.userId, player),
      await manage('DELETE', other.userId, player),
      await manage('DELETE', ownerId, player),
    ]) {
      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe('forbidden');
    }
    const left = await manage('DELETE', player.userId, player);
    expect(left.json()).toMatchObject({ isManager: false, roster: null });
  });

  it("refuse de nommer quelqu'un qui n'est pas inscrit", async () => {
    const { login, manage } = await setupManagers();
    const outsider = (await (await login('4')).call('GET', '/api/me')).json();
    const res = await manage('PUT', outsider.id);
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe('not_signed_up');
  });

  it('garde toujours le propriétaire comme gestionnaire', async () => {
    const { manage, ownerId } = await setupManagers();
    const res = await manage('DELETE', ownerId);
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe('owner_required');
  });
});
