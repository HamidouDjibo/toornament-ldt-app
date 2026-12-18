// Mode répétition : un serveur séparé (données dans data-demo/, port 3001)
// rempli de 32 gamers FICTIFS pour s'entraîner avant le jour J.
//   npm run build && npm run demo
process.env.DATA_DIR ??= 'data-demo';
process.env.PORT ??= '3001';
process.env.DEMO_MODE = '1';

const { db, flush } = await import('../server/store.ts');
const { uid } = await import('../shared/engine.ts');

if (!db.players.length) {
  const names = [
    'Kaizer', 'BlackPanther', 'Djeli', 'Gbaka', 'Zouglou', 'Akwaba', 'Lion225', 'Sankofa', 'Baobab', 'Titan07',
    'Plateau', 'Yopougon', 'Cocody', 'Treichville', 'Attiéké', 'Garba', 'Koffi', 'Mamadou', 'Ibrahim', 'Yao',
    'Kouassi', 'Aya', 'Drogbinho', 'Elephant', 'Abidjan', 'Bingerville', 'Marcory', 'Adjamé', 'Bouaké', 'Daloa',
    'Korhogo', 'Sassandra',
  ];
  db.players = names.map((pseudo) => ({ id: uid('p'), pseudo: `${pseudo} (démo)`, createdAt: Date.now() }));
  flush();
  console.log('32 gamers fictifs créés pour la répétition.');
}

await import('../server/index.ts');

export {};
