/** Les sauvegardes contiennent aussi des données Blizzard : leur âge s'ajoute à celui des données. */
export const BACKUP_DAYS = 7;

/** Un jour de marge sous les 30 jours imposés par les conditions d'utilisation de l'API Blizzard. */
export const RETENTION_DAYS = 29 - BACKUP_DAYS;
