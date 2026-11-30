import dotenv from 'dotenv';
import { prisma } from '../config/prisma.js';

dotenv.config();

const email = (process.argv[2] || '').trim().toLowerCase();

if (!email) {
  console.error('Usage: npm run make-admin -- user@example.com');
  process.exit(1);
}

try {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`User not found with email: ${email}`);
    process.exit(1);
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { isSuperAdmin: true },
  });
  console.log(`Success: ${user.name} (${user.email}) is now a Super Admin.`);
} finally {
  await prisma.$disconnect();
}
