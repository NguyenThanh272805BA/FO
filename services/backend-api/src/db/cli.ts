import { closeDatabase, initSchema, resetDatabase, seedDatabase } from './connection.js';

const action = process.argv[2] ?? 'init';

try {
  if (action === 'init') {
    const dbPath = initSchema();
    console.log(`[FO DB] Schema initialized at: ${dbPath}`);
  } else if (action === 'seed') {
    const dbPath = initSchema();
    seedDatabase();
    console.log(`[FO DB] Seed data loaded into: ${dbPath}`);
  } else if (action === 'reset') {
    const dbPath = resetDatabase();
    console.log(`[FO DB] Database reset to clean empty schema at: ${dbPath}`);
  } else {
    console.error(`Unknown action "${action}". Use: init | seed | reset`);
    process.exitCode = 1;
  }
} finally {
  closeDatabase();
}
