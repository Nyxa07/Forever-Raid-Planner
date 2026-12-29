import { formatParis, instanceName, type RaidDetail, ROLE_LABELS, ROLES } from '@frp/shared';
import { eq } from 'drizzle-orm';
import type { Deps } from '../app.ts';
import { raids } from '../db/schema.ts';
import type { DiscordMessage } from '../discord.ts';
import { conflict, forbidden } from '../errors.ts';
import { findChannel, findRaid } from './access.ts';
import { requireOpenSignups } from './commands.ts';
import { getRaid } from './queries.ts';

/** Raids dont un message est en train de partir. En mémoire : un arrêt de l'app les libère. */
const sending = new Set<string>();

/** Annonce les inscriptions ou, si elles l'ont déjà été, les rappelle. */
function raidMessage(raid: RaidDetail, isReminder: boolean, webUrl: string): DiscordMessage {
  const { presentByRole, raidSize } = raid;
  const present = ROLES.reduce((total, role) => total + presentByRole[role], 0);
  const signedUp = [
    `${present} ${present > 1 ? 'présents' : 'présent'} sur ${raidSize}`,
    ...ROLES.map((role) => `${ROLE_LABELS[role]} : ${presentByRole[role]}`),
  ];
  return {
    news: isReminder ? 'Rappel, inscriptions toujours ouvertes' : 'Inscriptions ouvertes',
    subject: raid.title,
    title: `${instanceName(raid.instance)} · ${formatParis(raid.startsAt)} (heure de Paris)`,
    text: present === 0 ? `${raidSize} places` : signedUp.join(' · '),
    link: { label: "Voir le raid et s'inscrire", url: `${webUrl}/raids/${raid.id}` },
  };
}

/**
 * Publie le raid sur le Discord de sa guilde. `lastPostedAt` est la date du dernier message que
 * l'utilisateur a vue : si un autre est parti depuis, le sien serait de trop.
 */
export async function announceRaid(
  { db, discord, config, now }: Pick<Deps, 'db' | 'discord' | 'config' | 'now'>,
  raidId: string,
  userId: number,
  lastPostedAt: string | null,
) {
  const access = findRaid(db, raidId, userId);
  const { raid, isManager, isGuildmate } = access;
  if (!isManager) throw forbidden();
  if (raid.guildId !== null && !isGuildmate) {
    throw forbidden('Il faut être membre de la guilde pour publier sur son Discord');
  }
  requireOpenSignups(raid, now());
  const channel = findChannel(db, access);
  if (!channel) throw conflict('no_webhook', "La guilde de ce raid n'est reliée à aucun Discord");
  const { webhook, postedAt } = channel;
  if (sending.has(raidId) || (postedAt?.toISOString() ?? null) !== lastPostedAt) {
    throw conflict(
      'stale_discord',
      'Un message est déjà parti ou en train de partir, recharge la page',
    );
  }

  const message = raidMessage(getRaid(db, raidId, userId, now()), postedAt !== null, config.webUrl);
  sending.add(raidId);
  try {
    if (!(await discord.post(webhook, message))) {
      throw conflict(
        'no_webhook',
        "Le webhook Discord de la guilde n'existe plus : il faut en relier un autre dans ses réglages",
      );
    }
    db.update(raids)
      .set({ discordPostedAt: now(), discordPostedTo: webhook.id })
      .where(eq(raids.id, raidId))
      .run();
  } finally {
    sending.delete(raidId);
  }
}
