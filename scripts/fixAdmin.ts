import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  await prisma.user.deleteMany({ where: { email: 'admin@rehearsal-lab.app' } });

  const email = process.env.ADMIN_EMAIL!;
  const password = process.env.ADMIN_PASSWORD!;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`User ${email} already exists.`);
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 12);
  await prisma.user.create({ data: { email, hashedPassword, role: 'ADMIN' } });
  console.log(`Created admin: ${email}`);
}

main().catch(console.error).finally(() => prisma.$disconnect());
