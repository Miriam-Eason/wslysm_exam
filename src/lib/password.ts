// 密码哈希与校验（基于原生多线程 @node-rs/bcrypt，兼容历史 bcryptjs $2a$/$2b$ 哈希）
import { hash, verify } from "@node-rs/bcrypt";

export async function hashPassword(plain: string, cost = 10): Promise<string> {
  return hash(plain, { cost });
}

export async function verifyPassword(plain: string, hashed: string): Promise<boolean> {
  return verify(plain, hashed);
}
