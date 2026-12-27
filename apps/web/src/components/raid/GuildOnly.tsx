import { loginUrl } from '../../lib/api.ts';
import { buttonClass, Notice } from '../ui.tsx';

/** Refus d'accès, avec la seule issue possible : relire ses personnages après avoir rejoint la guilde. */
export function GuildOnly({ raidId, message }: { raidId: string; message: string }) {
  return (
    <Notice>
      <p className="font-medium text-text">{message}.</p>
      <p className="mt-1 mb-3">
        Aucun de tes personnages n'en fait partie. Si tu viens de la rejoindre, déconnecte ton
        personnage en jeu, puis actualise.
      </p>
      <a href={loginUrl(`/raids/${raidId}`)} className={buttonClass('secondary')}>
        Actualiser depuis Battle.net
      </a>
    </Notice>
  );
}
