import type { SpecId } from '@frp/shared';

/** Images de Blizzard, dont l'API donne l'adresse : `/data/wow/media/playable-specialization/:treeId`. */
const ICONS: Record<SpecId, number> = {
  'warrior-arms': 132292,
  'warrior-fury': 132347,
  'warrior-protection': 132341,
  'paladin-holy': 135920,
  'paladin-protection': 135893,
  'paladin-retribution': 135873,
  'hunter-beast-mastery': 132164,
  'hunter-marksmanship': 132222,
  'hunter-survival': 132215,
  'rogue-assassination': 132292,
  'rogue-combat': 132090,
  'rogue-subtlety': 132320,
  'priest-discipline': 135987,
  'priest-holy': 135920,
  'priest-shadow': 136207,
  'shaman-elemental': 136048,
  'shaman-enhancement': 136051,
  'shaman-restoration': 136052,
  'mage-arcane': 135932,
  'mage-fire': 135810,
  'mage-frost': 135846,
  'warlock-affliction': 136145,
  'warlock-demonology': 136172,
  'warlock-destruction': 136186,
  'druid-balance': 136096,
  'druid-feral-tank': 132276,
  'druid-feral-melee': 132276,
  'druid-restoration': 136041,
};

/** Image du jeu, chargée chez Blizzard comme celles des objets. Sans nom : l'écrire à côté. */
export function SpecIcon({ spec }: { spec: SpecId }) {
  return (
    <img
      src={`https://render.worldofwarcraft.com/forever-eu/icons/56/${ICONS[spec]}.jpg`}
      alt=""
      className="size-5 shrink-0 rounded-sm bg-raised"
    />
  );
}
