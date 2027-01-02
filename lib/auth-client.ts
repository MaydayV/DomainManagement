export function readAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('auth_token');
}

export function writeAuthToken(token: string): void {
  localStorage.setItem('auth_token', token);
}

export function clearAuthToken(): void {
  localStorage.removeItem('auth_token');
}

// 只用来决定显示哪个页面；签名由服务器检查
export function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  try {
    const [payload, signature] = token.split('.');
    if (!signature) return false; // 旧版没有签名的令牌，需要重新登录
    const session = JSON.parse(atob(payload));
    if (!session?.authenticated) return false;
    if (session.expiresAt && session.expiresAt < Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}

export function authHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}` };
}
