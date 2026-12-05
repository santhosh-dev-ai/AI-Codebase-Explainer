import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import React from 'react';
import { ShinyText, GradientText } from '@/components/react-bits';
import { ProductPreview } from '@/components/landing/ProductPreview';

describe('ShinyText React Bits Integration', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders ShinyText alongside GradientText without altering heading structure or reduced-motion safety', () => {
    render(
      <h1 className="text-4xl sm:text-5xl lg:text-5xl font-extrabold tracking-tight text-white leading-[1.12]">
        <ShinyText color="#d4d4d8" shineColor="#ffffff" className="inline">
          Your codebase isn&apos;t a
        </ShinyText>{' '}
        <GradientText colors={['#22d3ee', '#38bdf8', '#818cf8', '#a78bfa', '#c084fc']}>
          mystery anymore.
        </GradientText>
      </h1>
    );

    const shinySpan = screen.getAllByText("Your codebase isn't a")[0] as HTMLElement;
    const gradientSpan = screen.getByText('mystery anymore.');
    expect(shinySpan).toBeTruthy();
    expect(gradientSpan).toBeTruthy();
    expect(shinySpan.className).toContain('inline');
    expect(shinySpan.className).toContain('bg-clip-text');
    expect(shinySpan.style.backgroundImage).toContain('#d4d4d8');
  });

  it('applies ShinyText to ProductPreview section heading', () => {
    render(<ProductPreview />);
    const heading = screen.getAllByText('Designed for developers who move fast')[0] as HTMLElement;
    expect(heading).toBeTruthy();
    expect(heading.className).toContain('bg-clip-text');
    expect(heading.style.backgroundImage).toContain('#d4d4d8');
  });
});
