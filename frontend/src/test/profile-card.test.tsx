import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import React from 'react';
import { ProfileCard } from '@/components/react-bits';
import { CodeIntelligenceGraph } from '@/components/landing/CodeIntelligenceGraph';

describe('ProfileCard & Live Graph Integration', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders standalone ProfileCard props, CSS custom properties, and fires onContactClick', () => {
    const onContactClick = vi.fn();
    const { container } = render(
      <ProfileCard
        name="Alex Mercer"
        title="Staff Architect"
        handle="amercer"
        status="Online"
        contactText="Message"
        theme="light"
        holo={0.75}
        glare={0.4}
        radius={20}
        onContactClick={onContactClick}
      />
    );

    expect(screen.getByText('Alex Mercer')).toBeTruthy();
    expect(screen.getByText('Staff Architect')).toBeTruthy();
    expect(screen.getByText('@amercer')).toBeTruthy();
    expect(screen.getByText('Online')).toBeTruthy();

    const button = screen.getByRole('button', { name: 'Message Alex Mercer' });
    fireEvent.click(button);
    expect(onContactClick).toHaveBeenCalledTimes(1);

    const card = container.firstElementChild as HTMLElement;
    expect(card.style.getPropertyValue('--pc-radius')).toBe('20px');
    expect(card.style.getPropertyValue('--pc-holo')).toBe('0.75');
    expect(card.style.getPropertyValue('--pc-glare')).toBe('0.4');
    expect(card.style.getPropertyValue('--pc-blend')).toBe('multiply');
  });

  it('renders CodeIntelligenceGraph inside ProfileCard container while preserving all graph controls and interactions', () => {
    const { container } = render(<CodeIntelligenceGraph />);

    expect(container.querySelector('.profile-card.profile-card--fluid')).toBeTruthy();
    expect(container.querySelector('.profile-card__body')).toBeTruthy();
    expect(container.querySelector('.profile-card__tile')).toBeTruthy();
    expect(container.querySelector('.profile-card__footer')).toBeNull();

    expect(screen.getByText('Simulate Analysis')).toBeTruthy();
    expect(screen.getByText('LIVE GRAPH')).toBeTruthy();
    expect(screen.getByText('Entry')).toBeTruthy();
    expect(screen.getByText('Route')).toBeTruthy();
    expect(screen.getByText('Service')).toBeTruthy();
    expect(screen.getByText('AI/LLM')).toBeTruthy();
    expect(screen.getByText('System idle. Ready for repository parsing.')).toBeTruthy();

    fireEvent.click(screen.getByText('parser.ts'));
    expect(screen.getByText('services/parser.ts')).toBeTruthy();
    expect(screen.getByText('480 LOC')).toBeTruthy();
    expect(screen.getByText('BabelParser')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'clear focus' }));
    expect(screen.queryByRole('button', { name: 'clear focus' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Simulate Analysis' }));
    expect(screen.getByText('Scanning AST...')).toBeTruthy();
    expect(screen.getByText('Initiating AST inspection sequence...')).toBeTruthy();
  });
});
