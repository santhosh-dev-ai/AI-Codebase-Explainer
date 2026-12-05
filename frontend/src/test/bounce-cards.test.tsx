import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import React from 'react';
import { BounceCards, type BounceCardCustomItem } from '@/components/react-bits';

const CAPABILITY_ITEMS: BounceCardCustomItem[] = [
  {
    id: 'understand-architecture',
    accent: 'cyan',
    ariaLabel: 'Understand Architecture',
    content: (
      <div>
        <h3>Understand Architecture</h3>
        <p>Extracts boundaries.</p>
      </div>
    ),
  },
  {
    id: 'explain-any-file',
    accent: 'purple',
    ariaLabel: 'Explain Any File',
    content: (
      <div>
        <h3>Explain Any File</h3>
        <p>Inspect exports.</p>
      </div>
    ),
  },
  {
    id: 'trace-dependencies',
    accent: 'cyan',
    ariaLabel: 'Trace Dependencies',
    content: (
      <div>
        <h3>Trace Dependencies</h3>
        <p>Follow import graphs.</p>
      </div>
    ),
  },
];

describe('BounceCards Official Component & Physics', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('staggers bounce-in entrance from scale(0) into spread fan slots and spreads neighbors on hover', async () => {
    let nowMs = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    const { container } = render(
      <BounceCards
        containerWidth={900}
        containerHeight={340}
        cardSize={220}
        cardHeight={240}
        spread={140}
        rotation={10}
        arc={20}
        pushDistance={90}
        hoverScale={1.07}
        bounciness={0.62}
        animationDelay={0}
        animationStagger={0.08}
        items={CAPABILITY_ITEMS}
        onCardClick={() => {}}
      />
    );

    const cards = Array.from(
      container.querySelectorAll('.bounce-cards__card')
    ) as HTMLElement[];
    expect(cards).toHaveLength(3);
    expect(cards[0].className).toContain('bounce-cards__card--custom');
    expect(cards[0].getAttribute('data-accent')).toBe('cyan');
    expect(cards[1].getAttribute('data-accent')).toBe('purple');

    // Step 15ms: card 0 (delay 0) starts scaling up while card 2 (stagger 0.16s) is still at scale(0)
    await act(async () => {
      nowMs = 15;
      const cb = rafCallbacks.shift();
      cb?.(nowMs);
    });

    expect(cards[0].style.transform).not.toContain('scale(0.0000)');
    expect(cards[2].style.transform).toContain('scale(0.0000)');

    // Advance enough frames so all 3 cards finish staggered appearance and settle near slots
    for (let step = 0; step < 30; step++) {
      await act(async () => {
        nowMs += 20;
        const cb = rafCallbacks.shift();
        cb?.(nowMs);
      });
    }

    // Focus middle card (index 1): lifts, straightens rotate(0deg), elevates z-index, sets data-active, and spreads neighbors
    const middleCard = screen.getByRole('button', { name: 'Explain Any File' });
    fireEvent.focus(middleCard);

    for (let step = 0; step < 15; step++) {
      await act(async () => {
        nowMs += 20;
        const cb = rafCallbacks.shift();
        cb?.(nowMs);
      });
    }

    expect(middleCard.hasAttribute('data-active')).toBe(true);
    expect(middleCard.style.zIndex).toBe('4');

    // Card 0 pushed left past its -140px slot; Card 2 pushed right past its +140px slot
    const card0Match = cards[0].style.transform.match(/translate3d\((-?[\d.]+)px/);
    const card2Match = cards[2].style.transform.match(/translate3d\((-?[\d.]+)px/);
    expect(Number(card0Match?.[1])).toBeLessThan(-160);
    expect(Number(card2Match?.[1])).toBeGreaterThan(160);
  });

  it('supports prefers-reduced-motion immediately without entrance delay', async () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    try {
      const { container } = render(
        <BounceCards animationDelay={0.5} animationStagger={0.2} items={CAPABILITY_ITEMS} />
      );

      await act(async () => {
        const cb = rafCallbacks.shift();
        cb?.(performance.now() + 16);
      });

      const cards = Array.from(
        container.querySelectorAll('.bounce-cards__card')
      ) as HTMLElement[];
      expect(cards[2].style.transform).toContain('scale(1.0000)');
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('preserves standard React Bits images mode and keyboard Enter click handler', () => {
    const onCardClick = vi.fn();
    render(
      <BounceCards
        images={[
          { src: '/one.png', alt: 'First screen' },
          { src: '/two.png', alt: 'Second screen' },
        ]}
        onCardClick={onCardClick}
      />
    );

    const firstButton = screen.getByRole('button', { name: 'First screen' });
    fireEvent.focus(firstButton);
    fireEvent.keyDown(firstButton, { key: 'Enter' });

    expect(onCardClick).toHaveBeenCalledWith(0);
    expect(screen.getByAltText('Second screen')).toBeTruthy();
  });
});

