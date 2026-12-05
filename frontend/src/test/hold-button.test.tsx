import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import React from 'react';
import { HoldButton } from '@/components/react-bits';

describe('HoldButton React Bits Component', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders official HoldButton variables, idle/done labels, and respects disabled state', () => {
    const onHold = vi.fn();
    render(
      <HoldButton
        doneLabel="Analyzing"
        backgroundColor="#151b2a"
        fillColor="#22d3ee"
        textColor="#f1f5f9"
        fillTextColor="#07090e"
        radius={12}
        holdTime={900}
        disabled={true}
        onHold={onHold}
      >
        Analyze
      </HoldButton>
    );

    const button = screen.getByRole('button');
    expect(button.getAttribute('data-phase')).toBe('idle');
    expect(button.getAttribute('data-direction')).toBe('right');
    expect(button.style.getPropertyValue('--hb-fill')).toBe('#22d3ee');
    expect(button.style.getPropertyValue('--hb-bg')).toBe('#151b2a');
    expect(button.style.getPropertyValue('--hb-radius')).toBe('12px');
    expect((button as HTMLButtonElement).disabled).toBe(true);

    fireEvent.keyDown(button, { key: 'Enter' });
    expect(button.getAttribute('data-phase')).toBe('idle');
    expect(onHold).not.toHaveBeenCalled();
  });

  it('completes hold after holdTime, triggers onHold once, enters done phase, and resets after resetAfter', async () => {
    vi.useFakeTimers();
    let nowMs = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    const onHold = vi.fn();
    const onTap = vi.fn();

    render(
      <HoldButton
        doneLabel="Analyzing"
        holdTime={800}
        resetAfter={500}
        onHold={onHold}
        onTap={onTap}
      >
        Analyze
      </HoldButton>
    );

    const button = screen.getByRole('button');
    fireEvent.keyDown(button, { key: 'Enter' });
    expect(button.getAttribute('data-phase')).toBe('holding');

    await act(async () => {
      nowMs += 900;
      await vi.advanceTimersByTimeAsync(900);
    });

    expect(onHold).toHaveBeenCalledTimes(1);
    expect(onTap).not.toHaveBeenCalled();
    expect(button.getAttribute('data-phase')).toBe('done');

    await act(async () => {
      nowMs += 500;
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(button.getAttribute('data-phase')).toBe('idle');
  });

  it('calls onTap on quick release under 250ms and cancels on Escape without calling onHold', async () => {
    vi.useFakeTimers();
    const onHold = vi.fn();
    const onTap = vi.fn();

    render(
      <HoldButton holdTime={900} onHold={onHold} onTap={onTap}>
        Analyze
      </HoldButton>
    );

    const button = screen.getByRole('button');

    // Quick keyboard press & release under 250ms
    fireEvent.keyDown(button, { key: ' ' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    fireEvent.keyUp(button, { key: ' ' });

    expect(onHold).not.toHaveBeenCalled();
    expect(onTap).toHaveBeenCalledTimes(1);
    expect(button.getAttribute('data-phase')).toBe('idle');

    // Holding then pressing Escape cancels cleanly
    fireEvent.keyDown(button, { key: 'Enter' });
    expect(button.getAttribute('data-phase')).toBe('holding');
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(button.getAttribute('data-phase')).toBe('idle');
    expect(onHold).not.toHaveBeenCalled();
  });
});
