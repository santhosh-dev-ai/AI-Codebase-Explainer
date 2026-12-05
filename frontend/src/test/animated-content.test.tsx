import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import React from 'react';
import { AnimatedContent } from '@/components/react-bits';

const createMatchMediaMock = (matches: boolean) =>
  vi.fn().mockImplementation((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));

describe('AnimatedContent React Bits Component', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    window.matchMedia = createMatchMediaMock(false);
  });

  afterEach(() => {
    cleanup();
    window.matchMedia = originalMatchMedia;
    vi.restoreAllMocks();
  });

  it('sets visibility visible on mount and renders children cleanly', async () => {
    const onStart = vi.fn();
    const onComplete = vi.fn();
    const { container } = render(
      <AnimatedContent
        trigger="mount"
        distance={40}
        duration={0.05}
        onStart={onStart}
        onComplete={onComplete}
      >
        <h2>Ship it before lunch</h2>
        <p>Every child animates cleanly.</p>
      </AnimatedContent>
    );

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.style.visibility).toBe('visible');
    expect(screen.getByText('Ship it before lunch')).toBeTruthy();
    expect(screen.getByText('Every child animates cleanly.')).toBeTruthy();
    await waitFor(() => {
      expect(onStart).toHaveBeenCalled();
      expect(onComplete).toHaveBeenCalled();
    });
  });

  it('mounts ScrollTrigger stagger grids safely and honors prefers-reduced-motion', () => {
    window.matchMedia = createMatchMediaMock(true);

    const onComplete = vi.fn();
    const { container } = render(
      <AnimatedContent stagger={0.09} threshold={0.12} onComplete={onComplete}>
        <div>Card 1</div>
        <div>Card 2</div>
        <div>Card 3</div>
        <div>Card 4</div>
      </AnimatedContent>
    );

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.style.visibility).toBe('visible');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('triggers reveal via IntersectionObserver when threshold=0 for bottom footer elements', async () => {
    const callbacks: IntersectionObserverCallback[] = [];
    class MockIO {
      constructor(cb: IntersectionObserverCallback) {
        callbacks.push(cb);
      }
      observe() {}
      disconnect() {}
      unobserve() {}
      takeRecords() {
        return [];
      }
      root = null;
      rootMargin = '';
      thresholds = [0];
    }
    const origIO = window.IntersectionObserver;
    window.IntersectionObserver = MockIO as unknown as typeof IntersectionObserver;

    const onStart = vi.fn();
    try {
      render(
        <AnimatedContent distance={12} duration={0.05} threshold={0} onStart={onStart}>
          <footer>Cinematic Developer Intelligence</footer>
        </AnimatedContent>
      );

      callbacks.forEach((cb) =>
        cb([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
      );

      await waitFor(() => {
        expect(onStart).toHaveBeenCalled();
      });
    } finally {
      window.IntersectionObserver = origIO;
    }
  });
});
