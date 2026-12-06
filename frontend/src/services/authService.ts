export interface AuthSession {
  token: string;
  email: string;
  name: string;
  mode: "local" | "cognito";
  expiresAt?: number;
}

const STORAGE_KEY = "nova_club_admin_session_v1";
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
const AUTH_MODE = (import.meta.env.VITE_AUTH_MODE || "local").toLowerCase();
const COGNITO_REGION = import.meta.env.VITE_COGNITO_REGION || "us-east-1";
const COGNITO_CLIENT_ID = import.meta.env.VITE_COGNITO_CLIENT_ID || "";

let memorySessionFallback: AuthSession | null = null;

export function isCognitoConfigured(): boolean {
  return AUTH_MODE === "cognito" && Boolean(COGNITO_CLIENT_ID);
}

function parseJwtExpSeconds(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = JSON.parse(atob(base64)) as { exp?: number };
    return typeof json.exp === "number" ? json.exp : null;
  } catch {
    return null;
  }
}

function saveSession(session: AuthSession): void {
  memorySessionFallback = session;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // fallback already held in memory
  }
}

export function logoutAdmin(): void {
  memorySessionFallback = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getAuthSession(): AuthSession | null {
  let session: AuthSession | null = memorySessionFallback;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      session = JSON.parse(raw) as AuthSession;
    }
  } catch {
    // keep memory fallback if storage blocked
  }

  if (!session || !session.token || !session.email) {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (session.expiresAt && session.expiresAt <= nowSec) {
    logoutAdmin();
    return null;
  }

  if (session.mode === "cognito") {
    const exp = parseJwtExpSeconds(session.token);
    if (exp !== null && exp <= nowSec) {
      logoutAdmin();
      return null;
    }
  }

  return session;
}

export function getAuthToken(): string | null {
  return getAuthSession()?.token ?? null;
}

async function safeParseJson(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function loginAdmin(email: string, password: string): Promise<AuthSession> {
  if (isCognitoConfigured()) {
    const endpoint = `https://cognito-idp.${COGNITO_REGION}.amazonaws.com/`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-amz-json-1.1",
        "X-Amz-Target": "AWSCognitoIdentityProviderService.InitiateAuth",
      },
      body: JSON.stringify({
        AuthFlow: "USER_PASSWORD_AUTH",
        ClientId: COGNITO_CLIENT_ID,
        AuthParameters: {
          USERNAME: email.trim(),
          PASSWORD: password,
        },
      }),
    });

    const data = (await safeParseJson(response)) as {
      AuthenticationResult?: { IdToken?: string };
      message?: string;
    };
    const idToken = data.AuthenticationResult?.IdToken;
    if (!response.ok || !idToken) {
      throw new Error(data.message || `Cognito sign-in failed (${response.status}).`);
    }

    const session: AuthSession = {
      token: idToken,
      email: email.trim().toLowerCase(),
      name: "Club Officer",
      mode: "cognito",
      expiresAt: parseJwtExpSeconds(idToken) ?? undefined,
    };
    saveSession(session);
    return session;
  }

  const response = await fetch(`${API_BASE}/auth/local-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const data = (await safeParseJson(response)) as {
    token?: string;
    expires_at?: number;
    user?: { email: string; name: string };
    error?: { message?: string };
  };
  if (!response.ok || !data.token || !data.user) {
    throw new Error(data.error?.message || "Invalid email or password.");
  }

  const session: AuthSession = {
    token: data.token,
    email: data.user.email,
    name: data.user.name,
    mode: "local",
    expiresAt: data.expires_at,
  };
  saveSession(session);
  return session;
}
