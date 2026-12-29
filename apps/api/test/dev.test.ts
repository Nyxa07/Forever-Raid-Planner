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
import {
  CANCELLED_GUILD,
  GUILD,
  GUILD_GUESTS,
  GUILDS,
  NEW_GUILD,
  OTHER_GUILD,
  PLAYERS,
  RECRUIT,
  STOPPED_GUILD,
  UNSTEADY_GUILD,
} from '../dev/players.ts';
import { devRoutes } from '../dev/routes.ts';
import { seed } from '../dev/seed.ts';
import { raids, users } from '../src/db/schema.ts';
import { runMaintenance } from '../src/maintenance.ts';
import { character, fakeBlizzard, type Player, setup, WEB } from './helpers.ts';

/** L'app de développement ; le compte 7 y est un vrai compte Battle.net. */
async function setupDev(now?: Date) {
  const real = fakeBlizzard({
    7: [character(1, { guild: { id: 5, name: 'Vraie guilde', slug: 'vraie-guilde' } })],
  });
  const blizzard = withFictionalPlayers(real, 'http://localhost:4100/dev/login');
  const ctx = await setup(blizzard);
  if (now) ctx.clock.now = now;
  seed(ctx.db, ctx.clock.now);
  devRoutes(ctx.app, {
    db: ctx.db,
    webUrl: WEB,
    battleNetUrl: real.authorizeUrl,
    now: () => ctx.clock.now,
  });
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

  it('a un joueur dans toutes les guildes, qui n’en configure que certaines', async () => {
    const { loginAs } = await setupDev();
    const player = await loginAs('Griffes');
    const guilds: GuildDetail[] = (await player.call('GET', '/api/guilds')).json();
    expect(new Set(guilds.map(({ id }) => id))).toEqual(new Set(GUILDS.map(({ id }) => id)));
    const configured = guilds.filter((guild) => guild.canConfigure).map(({ id }) => id);
    expect(configured).not.toContain(GUILD.id);
    expect(configured).toContain(NEW_GUILD.id);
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

  // Les raids sont datés du lancement : chaque état doit se voir quel que soit le jour de la semaine.
  it.each([10, 11, 12, 13, 14, 15, 16])(
    'montre chaque état de l’activité d’une guilde, base créée le %i janvier',
    async (day) => {
      const { loginAs } = await setupDev(new Date(`2027-01-${day}T21:00:00Z`));
      const player = await loginAs('Griffes');
      const activityOf = async ({ id }: { id: number }): Promise<GuildActivity> =>
        (await player.call('GET', `/api/guilds/${id}/activity`)).json();
      const planned = ({ weeks }: GuildActivity) => weeks.reduce((sum, w) => sum + w.planned, 0);

      const weekly = await activityOf(GUILD);
      expect(weekly.fill.length).toBeGreaterThan(1);
      expect(weekly.fill.some(({ average }) => average > 1)).toBe(true);
      expect(weekly.shortages.tank).toBeGreaterThan(0);
      expect(weekly.shortages.healer).toBeGreaterThan(0);
      // Annulés l'un avant son heure, l'autre après.
      expect(planned(weekly) - weekly.raids).toBe(2);
      const core = weekly.core?.members.map(({ name }) => name);
      expect(core).toContain('Brisefer');
      expect(core).not.toContain('Exilé');

      const spaced = await activityOf(OTHER_GUILD);
      expect(spaced.core?.members.length).toBeGreaterThan(0);
      const [since, oldestWeek] = [spaced.core?.since ?? '', spaced.weeks.at(-1)?.start ?? ''];
      expect(since < oldestWeek).toBe(true);

      expect(await activityOf(NEW_GUILD)).toMatchObject({ raids: 2, raidWeeks: 2, core: null });
      expect((await activityOf(UNSTEADY_GUILD)).core?.members).toEqual([]);

      const cancelled = await activityOf(CANCELLED_GUILD);
      expect(planned(cancelled)).toBeGreaterThan(0);
      expect(cancelled).toMatchObject({ raids: 0, raidWeeks: 4, core: null });

      const stopped = await activityOf(STOPPED_GUILD);
      expect(planned(stopped)).toBe(0);
      expect(stopped).toMatchObject({ raids: 0, raidWeeks: 4, core: null });
    },
  );

  it('montre chaque état de l’activité d’un joueur', async () => {
    const { loginAs } = await setupDev();
    const activityOf = async (pseudo: string): Promise<PlayerActivity> =>
      (await (await loginAs(pseudo)).call('GET', '/api/me/activity')).json();

    const twoCharacters = await activityOf('Brisefer');
    expect(twoCharacters.byCharacter).toHaveLength(2);
    expect(twoCharacters.byRole).toHaveLength(2);
    const member = await activityOf('Élowën');
    expect(member.raids).toBeGreaterThan(member.placed.raids);
    expect(member.lateWithdrawals).toBe(1);
    const benched = await activityOf('Plume');
    expect(benched.placed.group).toBeGreaterThan(0);
    expect(benched.placed.bench).toBeGreaterThan(0);

    expect((await activityOf('Phénix')).byCharacter).toMatchObject([
      { character: null, classId: 11 },
    ]);
    expect((await activityOf('Exilé')).raids).toBeGreaterThan(3);
    const unpublished = await activityOf('Cendrelune');
    expect(unpublished).toMatchObject({ placed: { raids: 0, group: 0, bench: 0 } });
    expect(unpublished.raids).toBeGreaterThan(0);

    expect(await activityOf('Dodo')).toMatchObject({ raids: 0, lateWithdrawals: 1 });
    // Retiré d'un raid décalé tard, puis d'un autre avant de s'y réinscrire.
    expect(await activityOf('Comète')).toMatchObject({ lateWithdrawals: 0 });
    expect(await activityOf('Nouveau')).toMatchObject({ raids: 0, lateWithdrawals: 0 });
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
    expect(body).toContain('&#60;script&#62;');
    expect(body).not.toContain('a"b');
  });

  it('ne donne le lien que des raids à venir', async () => {
    const { app, db, clock } = await setupDev();
    const { body } = await app.inject({ url: '/dev/login' });
    const linked = db
      .select()
      .from(raids)
      .all()
      .filter(({ id }) => body.includes(id));
    expect(linked).toHaveLength(2);
    expect(linked.every(({ startsAt }) => startsAt > clock.now)).toBe(true);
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
