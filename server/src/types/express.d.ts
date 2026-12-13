export interface AuthUser {
  id: string;
  email: string | null;
  fullName: string;
  role: 'patient' | 'admin';
  avatarUrl: string | null;
  isActive: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
      accessToken?: string;
      validatedQuery?: unknown;
    }
  }
}

export {};
