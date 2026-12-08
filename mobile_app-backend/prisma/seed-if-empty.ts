// Seeds the demo data only when the database has no users yet (first deploy),
// so restarts and redeploys keep whatever the client clicked through.
// Set FORCE_SEED=true to wipe and reseed on the next start.
// Run: tsx prisma/seed-if-empty.ts
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const users = await prisma.user.count();
await prisma.$disconnect();

if (users === 0 || process.env.FORCE_SEED === 'true') {
  console.log(users === 0 ? 'Database is empty: seeding demo data' : 'FORCE_SEED=true: wiping and reseeding demo data');
  await import('./seed.js');
} else {
  console.log(`Database already has ${users} users: skipping seed`);
}
