import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;

if (!email || !password || password.length < 16) {
  throw new Error("Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 16 characters");
}

const prisma = new PrismaClient();

try {
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({
    where: { email },
    update: { password: passwordHash, role: "ADMIN" },
    create: { email, password: passwordHash, role: "ADMIN" }
  });
  console.info(`Administrator ${email} was created or updated.`);
} finally {
  await prisma.$disconnect();
}
