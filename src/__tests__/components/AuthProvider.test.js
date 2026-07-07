/**
 * Component tests for AuthProvider and useAuth hook.
 */
import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';

// Mock Supabase before importing anything that uses it
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn().mockResolvedValue({
        data: { session: { user: { id: 'u1', email: 'test@example.com' } } },
        error: null,
      }),
      onAuthStateChange: jest.fn().mockImplementation(() => {
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }),
    },
    from: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: { user_id: 'u1', name: 'Test User', avatar_url: null },
        error: null,
      }),
    }),
  },
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/',
  redirect: jest.fn(),
}));

// AuthProvider is a named export
const { AuthProvider, useAuth } = require('@/components/layout/AuthProvider');

describe('AuthProvider', () => {
  it('renders children without crashing', async () => {
    await act(async () => {
      render(
        <AuthProvider>
          <div data-testid="child">hello</div>
        </AuthProvider>
      );
    });
    expect(screen.getByTestId('child')).toBeInTheDocument();
  });

  it('useAuth returns loading and user properties', async () => {
    function Consumer() {
      const auth = useAuth();
      return (
        <div>
          <span data-testid="has-loading">{typeof auth.loading}</span>
          <span data-testid="has-user">{String(auth.user === null || typeof auth.user === 'object')}</span>
        </div>
      );
    }

    await act(async () => {
      render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );
    });

    expect(screen.getByTestId('has-loading').textContent).toBe('boolean');
    expect(screen.getByTestId('has-user').textContent).toBe('true');
  });

  it('provides a context object with user, profile, and loading', async () => {
    let capturedAuth = null;
    function Consumer() {
      capturedAuth = useAuth();
      return null;
    }

    await act(async () => {
      render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );
    });

    expect(capturedAuth).not.toBeNull();
    expect(capturedAuth).toHaveProperty('user');
    expect(capturedAuth).toHaveProperty('profile');
    expect(capturedAuth).toHaveProperty('loading');
  });

  it('initial loading state is boolean', async () => {
    let auth = null;
    function Consumer() {
      auth = useAuth();
      return null;
    }
    await act(async () => {
      render(<AuthProvider><Consumer /></AuthProvider>);
    });
    expect(typeof auth.loading).toBe('boolean');
  });
});
