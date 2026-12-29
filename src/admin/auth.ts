/** Staff sign-in against Cognito's public API: just the four calls the panel needs. */
import { backendUrl } from '../data/source';

const STORAGE_KEY = 'buda-belleza:admin-session';

interface Config {
  cognitoUrl: string;
  clientId: string;
}

interface Session {
  idToken: string;
  refreshToken: string;
  /** Epoch milliseconds. */
  expiresAt: number;
}

export class AuthError extends Error {}
/** The session ended; the person has to sign in again. */
export class SignedOutError extends Error {}

let config: Promise<Config> | undefined;

function getConfig() {
  config ??= fetch(`${backendUrl}/catalog/config.json`)
    .then((response) => {
      if (!response.ok) throw new Error(`Config: HTTP ${response.status}`);
      return response.json() as Promise<Config>;
    })
    .catch((error: unknown) => {
      config = undefined;
      throw error;
    });
  return config;
}

const messages: Record<string, string> = {
  NotAuthorizedException: 'El correo o la contraseña no son correctos.',
  UserNotFoundException: 'El correo o la contraseña no son correctos.',
  InvalidPasswordException:
    'La contraseña debe tener al menos 10 caracteres, con letras minúsculas y números.',
  CodeMismatchException: 'El código no es correcto.',
  ExpiredCodeException: 'El código venció. Pide uno nuevo.',
  LimitExceededException: 'Demasiados intentos. Espera unos minutos.',
  TooManyRequestsException: 'Demasiados intentos. Espera unos minutos.',
  PasswordResetRequiredException: 'Tienes que cambiar tu contraseña. Usa «Olvidé mi contraseña».',
};

interface AuthResponse {
  ChallengeName?: string;
  Session?: string;
  AuthenticationResult?: { IdToken: string; RefreshToken?: string; ExpiresIn: number };
}

async function call(action: string, input: (clientId: string) => object): Promise<AuthResponse> {
  let response: Response;
  try {
    const { cognitoUrl, clientId } = await getConfig();
    response = await fetch(cognitoUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-amz-json-1.1',
        'x-amz-target': `AWSCognitoIdentityProviderService.${action}`,
      },
      body: JSON.stringify({ ClientId: clientId, ...input(clientId) }),
    });
  } catch {
    throw new Error('Sin conexión. Revisa tu internet e inténtalo de nuevo.');
  }
  const body = await response.json().catch(() => ({}));
  if (response.ok) return body;
  const type =
    String(body.__type ?? '')
      .split('#')
      .pop() ?? '';
  const message = messages[type] ?? 'No se pudo completar. Inténtalo de nuevo.';
  throw response.status < 500 ? new AuthError(message) : new Error(message);
}

function readSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    return null;
  }
}

function saveSession(response: AuthResponse, previousRefreshToken = '') {
  const result = response.AuthenticationResult;
  if (!result) throw new Error('No se pudo iniciar sesión. Inténtalo de nuevo.');
  const session: Session = {
    idToken: result.IdToken,
    refreshToken: result.RefreshToken ?? previousRefreshToken,
    expiresAt: Date.now() + result.ExpiresIn * 1000,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  return session;
}

export const hasSession = () => readSession() !== null;

/** Returns a challenge when the person must replace the temporary password first. */
export async function signIn(email: string, password: string): Promise<string | null> {
  const response = await call('InitiateAuth', () => ({
    AuthFlow: 'USER_PASSWORD_AUTH',
    AuthParameters: { USERNAME: email, PASSWORD: password },
  }));
  if (response.ChallengeName === 'NEW_PASSWORD_REQUIRED') return response.Session ?? '';
  saveSession(response);
  return null;
}

export async function setFirstPassword(email: string, password: string, challenge: string) {
  saveSession(
    await call('RespondToAuthChallenge', () => ({
      ChallengeName: 'NEW_PASSWORD_REQUIRED',
      Session: challenge,
      ChallengeResponses: { USERNAME: email, NEW_PASSWORD: password },
    })),
  );
}

export async function requestReset(email: string) {
  await call('ForgotPassword', () => ({ Username: email }));
}

export async function confirmReset(email: string, code: string, password: string) {
  await call('ConfirmForgotPassword', () => ({
    Username: email,
    ConfirmationCode: code,
    Password: password,
  }));
}

export function signOut() {
  const session = readSession();
  localStorage.removeItem(STORAGE_KEY);
  // Best effort: also ends the session on the server.
  if (session) void call('RevokeToken', () => ({ Token: session.refreshToken })).catch(() => {});
}

let refreshing: Promise<Session> | undefined;

async function refresh(session: Session) {
  try {
    const response = await call('InitiateAuth', () => ({
      AuthFlow: 'REFRESH_TOKEN_AUTH',
      AuthParameters: { REFRESH_TOKEN: session.refreshToken },
    }));
    return saveSession(response, session.refreshToken);
  } catch (error) {
    if (!(error instanceof AuthError)) throw error;
    localStorage.removeItem(STORAGE_KEY);
    throw new SignedOutError('Tu sesión terminó. Inicia sesión de nuevo.');
  }
}

export async function getToken() {
  const session = readSession();
  if (!session) throw new SignedOutError('Inicia sesión para continuar.');
  if (session.expiresAt - Date.now() > 60_000) return session.idToken;
  refreshing ??= refresh(session).finally(() => (refreshing = undefined));
  return (await refreshing).idToken;
}
