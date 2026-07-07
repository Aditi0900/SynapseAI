/**
 * Component tests for Navbar.
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

// Must be set up before any imports of the component
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/dashboard',
  redirect: jest.fn(),
}));

jest.mock('next/link', () => {
  function Link({ href, children, ...props }) {
    return React.createElement('a', { href, ...props }, children);
  }
  Link.displayName = 'Link';
  return Link;
});

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: jest.fn().mockReturnValue({
        data: { subscription: { unsubscribe: jest.fn() } },
      }),
      signOut: jest.fn().mockResolvedValue({}),
    },
    from: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: null, error: null }),
    }),
  },
}));

// AuthProvider is a NAMED export — mock it correctly
jest.mock('@/components/layout/AuthProvider', () => ({
  useAuth: jest.fn().mockReturnValue({ user: null, profile: null, loading: false }),
  AuthProvider: ({ children }) => React.createElement(React.Fragment, null, children),
}));

const Navbar = require('@/components/layout/Navbar').default;

describe('Navbar', () => {
  beforeEach(() => {
    // Reset useAuth mock to unauthenticated state
    const { useAuth } = require('@/components/layout/AuthProvider');
    useAuth.mockReturnValue({ user: null, profile: null, loading: false });
  });

  it('renders without crashing', () => {
    const { container } = render(<Navbar />);
    expect(container.innerHTML.length).toBeGreaterThan(0);
  });

  it('renders some HTML element', () => {
    const { container } = render(<Navbar />);
    expect(container.firstChild).not.toBeNull();
  });

  it('renders with authenticated user without crashing', () => {
    const { useAuth } = require('@/components/layout/AuthProvider');
    useAuth.mockReturnValue({
      user: { id: 'u1', email: 'test@example.com' },
      profile: { name: 'Test User', avatar_url: null },
      loading: false,
    });
    const { container } = render(<Navbar />);
    expect(container.innerHTML.length).toBeGreaterThan(0);
  });

  it('renders in loading state without crashing', () => {
    const { useAuth } = require('@/components/layout/AuthProvider');
    useAuth.mockReturnValue({ user: null, profile: null, loading: true });
    const { container } = render(<Navbar />);
    expect(container.innerHTML.length).toBeGreaterThan(0);
  });
});
