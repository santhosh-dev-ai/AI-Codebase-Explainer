import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import React from 'react';
import { GradientText } from '@/components/react-bits';

describe('GradientText React Bits Component', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders inline gradient text with cyan-to-purple stops inside Hero headline', () => {
    const colors = ['#22d3ee', '#38bdf8', '#818cf8', '#a78bfa', '#c084fc'];
    const { container } = render(
      <h1 className="text-4xl sm:text-5xl font-extrabold text-white">
        Your codebase isn&apos;t a{' '}
        <GradientText colors={colors} direction="horizontal" scale={1.35} animationSpeed={6} yoyo={true}>
          mystery anymore.
        </GradientText>
      </h1>
    );

    const textEl = screen.getByText('mystery anymore.');
    expect(textEl).toBeTruthy();

    const rootSpan = container.querySelector('h1 > span') as HTMLElement;
    expect(rootSpan.className).toContain('inline');
    expect(rootSpan.className).not.toContain('inline-flex');

    const gradVar = rootSpan.style.getPropertyValue('--gt-gradient');
    for (const hex of colors) {
      expect(gradVar).toContain(hex);
    }
  });
});
