import { connectDB, closeDB, getUsersCollection } from '../config/db.js';
import { env } from '../config/env.js';

async function seedAdmin(): Promise<void> {
  const email = env.SEED_ADMIN_EMAIL;
  if (!email) {
    throw new Error('SEED_ADMIN_EMAIL is required to promote an existing Better Auth user');
  }

  await connectDB();
  const result = await getUsersCollection().updateOne(
    { email: email.trim().toLowerCase() },
    {
      $set: {
        role: 'admin',
        status: 'active',
        updatedAt: new Date(),
      },
    }
  );

  if (result.matchedCount === 0) {
    throw new Error(`No Better Auth user exists with email ${email.trim().toLowerCase()}`);
  }
  console.log(`Admin ensured: ${email.trim().toLowerCase()}`);
}

seedAdmin()
  .catch((error) => {
    console.error('Failed to seed admin:', error);
    process.exitCode = 1;
  })
  .finally(() => closeDB());
