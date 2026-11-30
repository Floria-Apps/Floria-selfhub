import { create } from 'zustand';
import { isServerMode } from '@/lib/transport';
import { me, login as apiLogin, logout as apiLogout } from '@/lib/server-client';

export type AuthStatus = 'checking' | 'authenticated' | 'anonymous';

interface AuthState {
  status: AuthStatus;
  check: () => Promise<void>;
  login: (password: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  status: 'checking' as AuthStatus,

  async check() {
    if (!isServerMode()) {
      set({ status: 'authenticated' });
      return;
    }
    set({ status: 'checking' });
    try {
      const { authenticated } = await me();
      set({ status: authenticated ? 'authenticated' : 'anonymous' });
    } catch {
      set({ status: 'anonymous' });
    }
  },

  async login(password: string) {
    await apiLogin(password);
    set({ status: 'authenticated' });
  },

  async logout() {
    await apiLogout();
    set({ status: 'anonymous' });
  },
}));
