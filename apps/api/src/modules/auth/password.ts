import bcrypt from "bcryptjs";

/** Rejects malformed and legacy plaintext values instead of attempting a fallback. */
export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(password, passwordHash);
  } catch {
    return false;
  }
}
