import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import React from 'react';
import { BorderGlow } from '@/components/react-bits';

describe('BorderGlow React Bits Component', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders dark center surface, glow layers, and responds to pointer proximity', () => {
    const colors = ['#22d3ee', '#38bdf8', '#818cf8', '#a78bfa', '#c084fc'];
    const { container } = render(
      <BorderGlow
        colors={colors}
        glowColor="195 92 60"
        backgroundColor="#0f1420"
        borderRadius={16}
        glowRadius={26}
        idleGlow={0.38}
        animated={true}
      >
        <div className="p-4 space-y-4">
          <button type="button">GitHub Repository</button>
          <input placeholder="https://github.com/owner/repository" />
        </div>
      </BorderGlow>
    );

    expect(screen.getByText('GitHub Repository')).toBeTruthy();
    expect(screen.getByPlaceholderText('https://github.com/owner/repository')).toBeTruthy();

    const root = container.firstElementChild as HTMLElement;
    root.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 400, height: 200, right: 400, bottom: 200, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    expect(root.style.background).toMatch(/#0f1420|rgb\(15,\s*20,\s*32\)/);
    expect(root.style.borderRadius).toBe('16px');

    const borderLayer = root.children[0] as HTMLElement;
    const outerGlowLayer = root.children[2] as HTMLElement;
    expect(outerGlowLayer.style.inset).toBe('-26px');
    expect(Number(borderLayer.style.opacity)).toBeGreaterThanOrEqual(0.38);

    fireEvent.pointerEnter(root);
    fireEvent.pointerMove(root, { clientX: 5, clientY: 100 });
    expect(Number(borderLayer.style.opacity)).toBeGreaterThanOrEqual(0.38);
    expect(Number(outerGlowLayer.style.opacity)).toBeGreaterThan(0);
  });
});
