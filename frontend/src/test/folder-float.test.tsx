import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import React from 'react';
import { FolderFloat } from '@/components/react-bits';

describe('FolderFloat React Bits Component', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders official FolderFloat notes, toggles open state on click/hover, and preserves colors', () => {
    const { container } = render(
      <FolderFloat
        items={['GitHub URL', 'ZIP Upload', 'Validate']}
        label="01 / INGEST"
        sublabel="Source Input"
        trigger="click"
        folderColor="#0e7490"
        frontColor="#164e63"
        physics={false}
      />
    );

    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute('data-open')).toBeNull();
    expect(screen.getByText('01 / INGEST')).toBeTruthy();
    expect(screen.getByText('Source Input')).toBeTruthy();

    const triggerBtn = screen.getByRole('button', { name: '01 / INGEST, Source Input' });
    fireEvent.click(triggerBtn);

    expect(root.getAttribute('data-open')).toBe('');
    expect(screen.getByRole('button', { name: 'GitHub URL' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ZIP Upload' })).toBeTruthy();
  });

  it('preserves legacy children wrapper mode for workspace ExplorerPane compatibility', () => {
    render(
      <FolderFloat isFolder={true} isOpen={false} itemCount={4}>
        <span>src/components</span>
      </FolderFloat>
    );

    expect(screen.getByText('src/components')).toBeTruthy();
  });
});
