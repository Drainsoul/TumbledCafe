import bcrypt from "bcryptjs";

const COST = 10;

/**
 * Compared against when no user matches, so a login attempt takes about the same time
 * whether or not the email exists. Generated once, on first use.
 */
let dummyHash: Promise<string> | undefined;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, COST);
}

export async function verifyPassword(password: string, hash: string | null | undefined): Promise<boolean> {
  if (!hash) {
    dummyHash ??= bcrypt.hash("tumbled-cafe-no-such-user", COST);
    await bcrypt.compare(password, await dummyHash);
    return false;
  }
  return bcrypt.compare(password, hash);
}
