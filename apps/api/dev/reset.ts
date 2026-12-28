/** Repart d'une base de développement neuve, avec des raids datés d'aujourd'hui. */
import { connect } from 'node:net';
import { openDb } from '../src/db/index.ts';
import { deleteDevData, loadDevConfig } from './config.ts';
import { seed } from './seed.ts';

const { apiPort, databasePath } = loadDevConfig();

const portInUse = await new Promise<boolean>((resolve) => {
  const socket = connect(apiPort, 'localhost');
  socket.once('connect', () => {
    socket.destroy();
    resolve(true);
  });
  socket.once('error', () => resolve(false));
});

if (portInUse) {
  // Un serveur en marche continuerait d'écrire dans le fichier effacé.
  console.error(`Le port ${apiPort} est occupé : arrête « npm run dev » avant de réinitialiser.`);
  process.exitCode = 1;
} else {
  deleteDevData();
  const db = openDb(databasePath);
  seed(db, new Date());
  db.$client.close();
  console.log('Base de développement recréée. Lance « npm run dev ».');
}
