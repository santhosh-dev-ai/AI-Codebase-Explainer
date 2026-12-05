import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import React from 'react';
import { SpotlightCard } from '@/components/react-bits';

describe('SpotlightCard React Bits Component', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders SpotlightCard with dark surface variables, merged Tailwind classes, and pointer layers', () => {
    const { container } = render(
      <SpotlightCard
        spotlightColor="#22d3ee"
        theme="dark"
        className="p-0 rounded-2xl"
        data-testid="spotlight-box"
      >
        <span>Inside Spotlight</span>
      </SpotlightCard>
    );

    expect(screen.getByText('Inside Spotlight')).toBeTruthy();
    const card = screen.getByTestId('spotlight-box');
    expect(card.className).toContain('p-0');
    expect(card.className).not.toContain('p-8');
    expect(card.className).toContain('rounded-2xl');
    expect(card.className).not.toContain('rounded-3xl');
    expect(card.style.getPropertyValue('--spotlight-card-surface')).toBe('#111111');
    expect(container.querySelectorAll('span[aria-hidden="true"]').length).toBe(4);
  });
});
