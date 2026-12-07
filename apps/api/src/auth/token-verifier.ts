import type { ApiEnv } from '@medislot/config';
import { applicationDefault, cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth, type DecodedIdToken } from 'firebase-admin/auth';
import type { AppLogger } from '../lib/logger.js';
import { AppError } from '../middleware/error-handler.js';

export interface VerifiedFirebaseIdentity {
  readonly uid: string;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly phoneNumber: string | null;
  readonly displayName: string | null;
  readonly photoUrl: string | null;
  readonly signInProvider: string;
}

export interface FirebaseTokenVerifier {
  readonly isConfigured: boolean;
  verifyIdToken(idToken: string): Promise<VerifiedFirebaseIdentity>;
}

const FIREBASE_ADMIN_APP_NAME = 'medislot-api-admin';

function getOrInitializeFirebaseApp(env: ApiEnv, logger: AppLogger): App | null {
  const existing = getApps().find((app) => app.name === FIREBASE_ADMIN_APP_NAME);
  if (existing) {
    return existing;
  }

  if (env.FIREBASE_AUTH_EMULATOR_HOST) {
    process.env.FIREBASE_AUTH_EMULATOR_HOST = env.FIREBASE_AUTH_EMULATOR_HOST;
    logger.info(
      { emulatorHost: env.FIREBASE_AUTH_EMULATOR_HOST },
      'Initializing Firebase Admin SDK in Auth Emulator mode',
    );
    return initializeApp(
      { projectId: env.FIREBASE_PROJECT_ID ?? 'medislot-emulator' },
      FIREBASE_ADMIN_APP_NAME,
    );
  }

  if (env.FIREBASE_PROJECT_ID && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY) {
    logger.info(
      { projectId: env.FIREBASE_PROJECT_ID },
      'Initializing Firebase Admin SDK with service account credentials',
    );
    return initializeApp(
      {
        credential: cert({
          projectId: env.FIREBASE_PROJECT_ID,
          clientEmail: env.FIREBASE_CLIENT_EMAIL,
          privateKey: env.FIREBASE_PRIVATE_KEY,
        }),
        projectId: env.FIREBASE_PROJECT_ID,
      },
      FIREBASE_ADMIN_APP_NAME,
    );
  }

  if (env.FIREBASE_USE_ADC) {
    logger.info(
      { projectId: env.FIREBASE_PROJECT_ID ?? 'auto' },
      'Initializing Firebase Admin SDK with Application Default Credentials',
    );
    return initializeApp(
      {
        credential: applicationDefault(),
        ...(env.FIREBASE_PROJECT_ID ? { projectId: env.FIREBASE_PROJECT_ID } : {}),
      },
      FIREBASE_ADMIN_APP_NAME,
    );
  }

  return null;
}

function mapDecodedToken(decoded: DecodedIdToken): VerifiedFirebaseIdentity {
  const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : null;
  const phoneNumber = typeof decoded.phone_number === 'string' ? decoded.phone_number.trim() : null;
  const displayName = typeof decoded.name === 'string' ? decoded.name.trim() || null : null;
  const photoUrl = typeof decoded.picture === 'string' ? decoded.picture.trim() || null : null;
  const signInProvider =
    typeof decoded.firebase?.sign_in_provider === 'string'
      ? decoded.firebase.sign_in_provider
      : 'unknown';

  return {
    uid: decoded.uid,
    email: email && email.length > 0 ? email : null,
    emailVerified: Boolean(decoded.email_verified),
    phoneNumber: phoneNumber && phoneNumber.length > 0 ? phoneNumber : null,
    displayName,
    photoUrl,
    signInProvider,
  };
}

function mapFirebaseVerifyError(error: unknown): AppError {
  const firebaseCode =
    error && typeof error === 'object' && 'code' in error ? String(error.code) : '';

  if (firebaseCode === 'auth/id-token-expired') {
    return new AppError(401, 'UNAUTHORIZED', 'Authentication token has expired');
  }
  if (firebaseCode === 'auth/id-token-revoked') {
    return new AppError(401, 'UNAUTHORIZED', 'Authentication session has been revoked');
  }
  if (firebaseCode === 'auth/user-disabled') {
    return new AppError(403, 'ACCOUNT_DISABLED', 'Firebase account is disabled');
  }
  if (
    firebaseCode === 'auth/argument-error' ||
    firebaseCode === 'auth/invalid-id-token' ||
    firebaseCode === 'auth/invalid-argument'
  ) {
    return new AppError(401, 'UNAUTHORIZED', 'Invalid authentication token');
  }

  return new AppError(401, 'UNAUTHORIZED', 'Authentication token verification failed');
}

export function createFirebaseTokenVerifier(env: ApiEnv, logger: AppLogger): FirebaseTokenVerifier {
  const app = getOrInitializeFirebaseApp(env, logger);

  if (!app) {
    return {
      isConfigured: false,
      async verifyIdToken(): Promise<VerifiedFirebaseIdentity> {
        throw new AppError(
          503,
          'SERVICE_UNAVAILABLE',
          'Firebase Authentication is not configured on this server',
        );
      },
    };
  }

  const auth: Auth = getAuth(app);

  return {
    isConfigured: true,
    async verifyIdToken(idToken: string): Promise<VerifiedFirebaseIdentity> {
      try {
        const decoded = await auth.verifyIdToken(idToken, env.FIREBASE_CHECK_REVOKED);
        return mapDecodedToken(decoded);
      } catch (err) {
        if (err instanceof AppError) {
          throw err;
        }
        throw mapFirebaseVerifyError(err);
      }
    },
  };
}
