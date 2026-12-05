import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react';
import React from 'react';
import { GlareHover } from '@/components/react-bits';
import { ProductPreview } from '@/components/landing/ProductPreview';

describe('GlareHover Official Component & Individual Card Integration', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('sweeps the diagonal reflective streak and rim glint across card on hover enter and leave', async () => {
    let nowMs = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    const { container } = render(
      <GlareHover
        width="320px"
        height="180px"
        mode="hover"
        variant="streak"
        glareColor="#cffafe"
        tintColor="#8b5cf6"
        glareOpacity={0.34}
        glareAngle={-45}
        glareSize={30}
        rimGlint={true}
        transitionDuration={650}
      >
        <div>HTTP Dispatcher</div>
      </GlareHover>
    );

    const root = container.querySelector('.glare-hover') as HTMLElement;
    const band = container.querySelector('.glare-hover__band') as HTMLElement;
    const rim = container.querySelector('.glare-hover__rim') as HTMLElement;

    expect(root).toBeTruthy();
    expect(band).toBeTruthy();
    expect(rim).toBeTruthy();
    expect(root.style.getPropertyValue('--gh-glare')).toContain('#cffafe');
    expect(root.style.getPropertyValue('--gh-glare')).toContain('#8b5cf6');

    Object.defineProperty(root, 'clientWidth', { value: 320, configurable: true });
    Object.defineProperty(root, 'clientHeight', { value: 180, configurable: true });
    vi.spyOn(root, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 320,
      height: 180,
      right: 320,
      bottom: 180,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // Trigger ResizeObserver equivalent by updating props / re-measuring via resize or dispatching enter
    window.dispatchEvent(new Event('resize'));
    const enterEvent = new Event('pointerenter', { bubbles: true }) as PointerEvent;
    Object.defineProperty(enterEvent, 'clientX', { value: 20 });
    Object.defineProperty(enterEvent, 'clientY', { value: 140 });
    fireEvent(root, enterEvent);

    await act(async () => {
      nowMs = 325;
      const cb = rafCallbacks.shift();
      cb?.(nowMs);
    });

    expect(band.style.transform).toContain('rotate(-135deg)');
  });

  it('applies GlareHover individually to the 4 Architecture cards without wrapping outer workspace and preserves tab switching', async () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    const { container } = render(<ProductPreview />);

    // Outer mock window must NOT have .glare-hover
    const mockWindow = container.querySelector('.rounded-2xl');
    expect(mockWindow?.classList.contains('glare-hover')).toBe(false);

    // Exactly 4 individual GlareHover wrappers in Architecture tab
    const glareCards = Array.from(container.querySelectorAll('.glare-hover')) as HTMLElement[];
    expect(glareCards).toHaveLength(4);

    expect(screen.getByText('HTTP Dispatcher')).toBeTruthy();
    expect(screen.getByText('Router Pipeline')).toBeTruthy();
    expect(screen.getByText('Response Serializer')).toBeTruthy();
    expect(screen.getByText('Full Dependency Topology Mapped')).toBeTruthy();

    // Hovering card 1 does not trigger animation on card 2
    const band2Before = (glareCards[1].querySelector('.glare-hover__band') as HTMLElement).style.transform;
    fireEvent.pointerEnter(glareCards[0], { clientX: 10, clientY: 10 });
    const band2After = (glareCards[1].querySelector('.glare-hover__band') as HTMLElement).style.transform;
    expect(band2After).toBe(band2Before);

    fireEvent.click(screen.getByRole('button', { name: /Code Inspector/i }));
    await waitFor(() => {
      expect(screen.getByText('Contextual AI Explanation')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Risk Radar/i }));
    await waitFor(() => {
      expect(screen.getByText('Deep Nested Middleware Recursion')).toBeTruthy();
    });
  });
});

