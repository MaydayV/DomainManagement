import { createHash, createHmac, scryptSync, timingSafeEqual } from 'crypto';
import { SessionInfo } from '@/types';

const SESSION_DURATION = 24 * 60 * 60 * 1000; // 24 小时

// 签名密钥由访问密码派生，不需要额外配置；修改密码后，旧令牌全部失效
let cachedKey: { password: string; key: Buffer } | null = null;

function getSigningKey(): Buffer | null {
  const password = process.env.ACCESS_PASSWORD;
  if (!password) return null;

  if (cachedKey?.password !== password) {
    cachedKey = { password, key: scryptSync(password, 'domain-management:session:v1', 32) };
  }
  return cachedKey.key;
}

function sign(payload: string, key: Buffer): string {
  return createHmac('sha256', key).update(payload).digest('base64url');
}

// 固定时间比较，避免通过响应时间猜测内容
function safeEqual(a: string, b: string): boolean {
  const hash = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(a), hash(b));
}

// 验证密码
export function verifyPassword(password: unknown): boolean {
  const correctPassword = process.env.ACCESS_PASSWORD;
  
  if (!correctPassword) {
    console.error('ACCESS_PASSWORD environment variable is not set');
    return false;
  }
  
  return typeof password === 'string' && safeEqual(password, correctPassword);
}

// 创建会话信息
export function createSession(): SessionInfo {
  return {
    authenticated: true,
    expiresAt: Date.now() + SESSION_DURATION,
  };
}

// 验证会话
export function validateSession(session: SessionInfo | null): boolean {
  return (
    session?.authenticated === true &&
    typeof session.expiresAt === 'number' &&
    session.expiresAt > Date.now()
  );
}

// 从请求头获取会话信息；签名不正确的令牌一律返回 null
export function getSessionFromHeader(authHeader: string | null): SessionInfo | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  
  try {
    const [payload, signature, ...rest] = authHeader.substring(7).split('.');
    const key = getSigningKey();
    if (!key || !payload || !signature || rest.length > 0) return null;
    if (!safeEqual(signature, sign(payload, key))) return null;

    return JSON.parse(Buffer.from(payload, 'base64').toString());
  } catch {
    return null;
  }
}

// 创建会话令牌，格式为「内容.签名」
export function createSessionToken(session: SessionInfo): string {
  const key = getSigningKey();
  if (!key) throw new Error('ACCESS_PASSWORD environment variable is not set');

  const payload = Buffer.from(JSON.stringify(session)).toString('base64');
  return `${payload}.${sign(payload, key)}`;
}

