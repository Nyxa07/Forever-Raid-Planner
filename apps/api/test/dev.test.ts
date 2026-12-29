import type {
  Character,
  GuildActivity,
  GuildDetail,
  PlayerActivity,
  RaidDetail,
  RaidSummary,
} from '@frp/shared';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { withFictionalPlayers } from '../dev/blizzard.ts';
import { loadDevConfig } from '../dev/config.ts';
import { GUILD, GUILD_GUESTS, OTHER_GUILD, PLAYERS, RECRUIT } from '../dev/players.ts';
import { devRoutes } from '../dev/routes.ts';
import { seed } from '../dev/seed.ts';
import { raids, users } from '../src/db/schema.ts';
import { runMaintenance } from '../src/maintenance.ts';
import { character, fakeBlizzard, type Player, setup, WEB } from './helpers.ts';

/** L'app de développement ; le compte 7 y est un vrai compte Battle.net. */
async function setupDev() {
  const real = fakeBlizzard({
    7: [character(1, { guild: { id: 5, name: 'Vraie guilde', slug: 'vraie-guilde' } })],
  });
  const blizzard = withFictionalPlayers(real, 'http://localhost:4100/dev/login');
  const ctx = await setup(blizzard);
  seed(ctx.db, ctx.clock.now);
  devRoutes(ctx.app, { db: ctx.db, webUrl: WEB, battleNetUrl: real.authorizeUrl });
  const loginAs = (pseudo: string) =>
    ctx.login(PLAYERS.find((p) => p.pseudo === pseudo)?.bnetId ?? '');
  return { ...ctx, blizzard, loginAs };
}

const listRaids = async (player: Player): Promise<RaidSummary[]> =>
  (await player.call('GET', '/api/raids')).json();

describe('jeu de données fictif', () => {
  it('ouvre au membre les raids de sa guilde, sans ceux des autres', async () => {
    const { db, loginAs } = await setupDev();
    const newcomer = await loginAs('Nouveau');
    const seen = await listRaids(newcomer);
    expect(seen.map((r) => [r.raidSize, r.status])).toEqual([
      [10, 'closed'],
      [10, 'open'],
      [20, 'cancelled'],
      [20, 'open'],
      [40, 'open'],
      // Déjà passé, mais cette semaine.
      [20, 'open'],
    ]);
    expect(seen.every((r) => !r.isManager && r.myAttendance === null)).toBe(true);

    const elsewhere = db.select().from(raids).where(eq(raids.guildId, -2)).get();
    expect((await newcomer.call('GET', `/api/raids/${elsewhere?.id}`)).statusCode).toBe(403);
    expect(await listRaids(await loginAs('Étranger'))).toEqual([]);
  });

  it('a un joueur dans les deux guildes, pour passer de l’une à l’autre', async () => {
    const { loginAs } = await setupDev();
    const player = await loginAs('Griffes');
    const guilds: GuildDetail[] = (await player.call('GET', '/api/guilds')).json();
    expect(new Set(guilds.map(({ id }) => id))).toEqual(new Set([GUILD.id, OTHER_GUILD.id]));
  });

  it("donne à l'officier un raid à composer et un autre déjà réparti", async () => {
    const { loginAs } = await setupDev();
    const officer = await loginAs('Brisefer');
    const [toCompose, draft] = await Promise.all(
      (await listRaids(officer))
        .filter((r) => r.isManager)
        .map(
          async (r): Promise<RaidDetail> =>
            (await officer.call('GET', `/api/raids/${r.id}`)).json(),
        ),
    );
    const placed = (raid?: RaidDetail) => raid?.roster?.groups.map((g) => g.signupIds.length);
    expect(placed(toCompose)).toEqual([0, 0, 0, 0]);
    expect(toCompose?.signups.length).toBeGreaterThan(20);
    expect(placed(draft)).toEqual(Array(8).fill(5));
    expect(draft?.rosterPublished).toBe(false);
  });

  it("fait d'un vrai compte un membre de la guilde, qui gère aussi des raids", async () => {
    const { login } = await setupDev();
    const me = await login('7');
    const mine: Character[] = (await me.call('GET', '/api/characters')).json();
    expect(mine.map((c) => [c.fullName, c.guild?.name])).toEqual([
      ['Perso1 Test', 'Vraie guilde'],
      ['Recrue Fictive', 'Les Veilleurs'],
    ]);
    const seen = await listRaids(me);
    expect(seen.filter((r) => r.isManager)).toHaveLength(3);
    expect(seen.filter((r) => !r.isManager)).toHaveLength(3);
  });

  it('a de quoi remplir les bilans de la guilde et du joueur', async () => {
    const { loginAs } = await setupDev();
    const member = await loginAs('Élowën');
    const guild: GuildActivity = (await member.call('GET', '/api/guilds/-1/activity')).json();
    expect(guild.weeks.filter((w) => w.planned > w.cancelled).length).toBeGreaterThan(4);
    expect(guild.weeks.some((w) => w.cancelled > 0)).toBe(true);
    expect(guild.fill.length).toBeGreaterThan(1);
    expect(guild.shortages.tank).toBeGreaterThan(0);
    expect(guild.core?.members.length).toBeGreaterThan(0);

    const mine: PlayerActivity = (await member.call('GET', '/api/me/activity')).json();
    expect(mine.placed.group).toBeGreaterThan(0);
    expect(mine.raids).toBeGreaterThan(mine.placed.raids);
    expect(mine.lateWithdrawals).toBe(1);
    const master: PlayerActivity = (
      await (await loginAs('Brisefer')).call('GET', '/api/me/activity')
    ).json();
    expect(master.byCharacter).toHaveLength(2);
    // Une guilde et un joueur sans aucun raid passé, pour voir les pages vides.
    const other = await loginAs('Cendrelune');
    expect((await other.call('GET', '/api/guilds/-2/activity')).json()).toMatchObject({ fill: [] });
    const newcomer = await loginAs('Nouveau');
    expect((await newcomer.call('GET', '/api/me/activity')).json()).toMatchObject({ raids: 0 });
  });

  it('garde les raids modifiés et des joueurs à jour aux lancements suivants', async () => {
    const { db, clock, blizzard } = await setupDev();
    const before = db.select().from(raids).all().length;
    db.update(raids).set({ title: 'Renommé' }).run();

    const later = new Date(clock.now.getTime() + 40 * 86_400_000);
    seed(db, later);
    const errors: unknown[] = [];
    await runMaintenance({
      db,
      blizzard,
      fetchItemLevels: async () => new Map(),
      now: () => later,
      onError: (err) => errors.push(err),
    });
    // Le joueur dont la fiche simule une panne, et son personnage seul.
    expect(errors).toHaveLength(1);
    expect(db.select().from(raids).where(eq(raids.title, 'Renommé')).all()).toHaveLength(before);
    const known = db.select().from(users).all();
    expect(known).toHaveLength(PLAYERS.length);
    expect(known.every((u) => u.battletag !== null)).toBe(true);
    expect(await db.query.characters.findMany()).toHaveLength(
      [...PLAYERS.flatMap((p) => p.characters), ...GUILD_GUESTS, RECRUIT].length,
    );
  });
});

describe('page de connexion locale', () => {
  it('propose Battle.net et chaque joueur fictif, en échappant les titres saisis', async () => {
    const { app, db } = await setupDev();
    db.update(raids).set({ title: '<script>' }).run();
    const { body } = await app.inject({ url: '/dev/login', query: { state: 'a"b' } });
    expect(body).toContain('https://bnet.test/authorize');
    for (const { pseudo } of PLAYERS) expect(body).toContain(`>${pseudo}</a>`);
    expect(body).not.toContain('<script>');
    expect(body).not.toContain('a"b');
  });
});

describe('configuration locale', () => {
  it('se passe de .env', () => {
    expect(loadDevConfig({})).toMatchObject({ hasBattleNet: false, host: 'localhost' });
    expect(loadDevConfig({ CLIENT_ID: '', CLIENT_SECRET: '' }).hasBattleNet).toBe(false);
    expect(loadDevConfig({ CLIENT_ID: 'a', CLIENT_SECRET: 'b' }).hasBattleNet).toBe(true);
  });

  it("n'écoute qu'en local, sur une base à part", () => {
    const config = loadDevConfig({ API_HOST: '0.0.0.0', DATABASE_PATH: './data/app.db' });
    expect(config.host).toBe('localhost');
    expect(config.databasePath).toMatch(/data\/dev\/app\.db$/);
  });

  it('refuse de démarrer sur un serveur hébergé', () => {
    expect(() => loadDevConfig({ PUBLIC_URL: 'https://raid.example.com' })).toThrow('PUBLIC_URL');
  });
});
