import bcrypt from 'bcryptjs';
import { connectDB, closeDB, getUsersCollection } from '../config/db.js';
import { env } from '../config/env.js';

async function seedAdmin(): Promise<void> {
  const email = env.SEED_ADMIN_EMAIL;
  const password = env.SEED_ADMIN_PASSWORD;
  const name = env.SEED_ADMIN_NAME;

  if (!email || !password || !name) {
    throw new Error(
      'SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD and SEED_ADMIN_NAME are required to seed an admin'
    );
  }

  await connectDB();
  const now = new Date();
  const passwordHash = await bcrypt.hash(password, 12);

  await getUsersCollection().updateOne(
    { email: email.trim().toLowerCase() },
    {
      $set: {
        name: name.trim(),
        role: 'admin',
        status: 'active',
        passwordHash,
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    { upsert: true }
  );

  console.log(`Admin ensured: ${email.trim().toLowerCase()}`);
}

seedAdmin()
  .catch((error) => {
    console.error('Failed to seed admin:', error);
    process.exitCode = 1;
  })
  .finally(() => closeDB());
