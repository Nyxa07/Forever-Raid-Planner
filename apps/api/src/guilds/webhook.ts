import { eq } from 'drizzle-orm';
import type { Deps } from '../app.ts';
import type { Db, DbOrTx } from '../db/index.ts';
import { guildWebhooks } from '../db/schema.ts';
import type { Webhook } from '../discord.ts';
import { badRequest } from '../errors.ts';
import { requireConfigure } from './rights.ts';

/** Où publier pour la guilde, ou null. Son jeton est secret : il ne sort jamais de l'API. */
export function webhookOf(db: DbOrTx, guildId: number): Webhook | null {
  const { webhookId: id, token } = guildWebhooks;
  const query = db.select({ id, token }).from(guildWebhooks);
  return query.where(eq(guildWebhooks.guildId, guildId)).get() ?? null;
}

/** Relie la guilde à un channel Discord, à la place du précédent, après avoir vérifié le webhook. */
export async function linkWebhook(
  { db, discord }: Pick<Deps, 'db' | 'discord'>,
  guildId: number,
  userId: number,
  address: string,
) {
  requireConfigure(db, guildId, userId);
  const webhook = await discord.findWebhook(address);
  if (!webhook) {
    throw badRequest(
      'unknown_webhook',
      "Discord ne connaît pas ce webhook : vérifie que l'adresse est complète",
    );
  }
  const values = { webhookId: webhook.id, token: webhook.token };
  db.insert(guildWebhooks)
    .values({ guildId, ...values })
    .onConflictDoUpdate({ target: guildWebhooks.guildId, set: values })
    .run();
}

export function unlinkWebhook(db: Db, guildId: number, userId: number) {
  requireConfigure(db, guildId, userId);
  db.delete(guildWebhooks).where(eq(guildWebhooks.guildId, guildId)).run();
}
