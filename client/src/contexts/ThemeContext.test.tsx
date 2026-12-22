import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from './ThemeContext';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

function createStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
    clear: () => data.clear(),
  };
}

function mockMatchMedia(matches = false) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('ThemeProvider', () => {
  let storage: ReturnType<typeof createStorage>;

  beforeEach(() => {
    storage = createStorage();
    vi.stubGlobal('localStorage', storage);
    document.documentElement.className = '';
    mockMatchMedia(false);
  });

  it('starts in the white theme and toggles to the black theme', () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    expect(document.documentElement.classList.contains('dark')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Switch to black theme' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(storage.getItem('skylab.theme')).toBe('dark');
  });

  it('restores a saved black theme preference', () => {
    storage.setItem('skylab.theme', 'dark');
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(screen.getByRole('button', { name: 'Switch to white theme' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Switch to white theme' }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(storage.getItem('skylab.theme')).toBe('light');
  });
});
