import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React, { useState } from 'react';
import { ExplorerPane } from '@/components/workspace/ExplorerPane';
import type { FileNode } from '@/types/codebase.types';

describe('Explorer Accessibility and Tree Navigation (REL-09, REL-10)', () => {
  const mockFiles: FileNode[] = [
    {
      name: 'src',
      path: 'src',
      type: 'directory',
      children: [
        {
          name: 'index.ts',
          path: 'src/index.ts',
          type: 'file',
        },
        {
          name: 'utils.ts',
          path: 'src/utils.ts',
          type: 'file',
        },
      ],
    },
    {
      name: 'package.json',
      path: 'package.json',
      type: 'file',
    },
  ];

  function TestHarness({
    initialExpanded = new Set<string>(),
    selectedPath = null as string | null,
    onFileClick = vi.fn(),
  }: {
    initialExpanded?: Set<string>;
    selectedPath?: string | null;
    onFileClick?: (path: string) => void;
  }) {
    const [expanded, setExpanded] = useState<Set<string>>(initialExpanded);
    const handleToggle = (path: string) => {
      setExpanded((prev) => {
        const next = new Set(prev);
        if (next.has(path)) {
          next.delete(path);
        } else {
          next.add(path);
        }
        return next;
      });
    };

    return (
      <ExplorerPane
        nodes={mockFiles}
        isLoading={false}
        expandedFolders={expanded}
        onToggleFolder={handleToggle}
        onFileClick={onFileClick}
        selectedPath={selectedPath}
        highlightedPaths={new Set()}
      />
    );
  }

  it('renders tree with role="tree" and accessible label', () => {
    render(<TestHarness />);

    const tree = screen.getByRole('tree', { name: /file explorer/i });
    expect(tree).toBeDefined();
  });

  it('renders directory and file items with role="treeitem" and correct aria attributes', () => {
    render(<TestHarness selectedPath="src" />);

    const treeItems = screen.getAllByRole('treeitem');
    expect(treeItems.length).toBeGreaterThanOrEqual(2);

    const srcDir = treeItems.find((el) => el.textContent?.includes('src'));
    expect(srcDir).toBeDefined();
    expect(srcDir?.getAttribute('aria-expanded')).toBe('false');
    expect(srcDir?.getAttribute('aria-selected')).toBe('true');

    const pkgFile = treeItems.find((el) => el.textContent?.includes('package.json'));
    expect(pkgFile).toBeDefined();
    expect(pkgFile?.getAttribute('aria-expanded')).toBeNull();
    expect(pkgFile?.getAttribute('aria-selected')).toBe('false');
  });

  it('handles keyboard navigation: ArrowDown and ArrowUp between items', () => {
    render(<TestHarness />);

    const treeItems = screen.getAllByRole('treeitem');
    const firstItem = treeItems[0];
    const secondItem = treeItems[1];

    firstItem.focus();
    expect(document.activeElement).toBe(firstItem);

    fireEvent.keyDown(firstItem, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(secondItem);

    fireEvent.keyDown(secondItem, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(firstItem);
  });

  it('handles keyboard navigation: Home and End keys', () => {
    render(<TestHarness />);

    const treeItems = screen.getAllByRole('treeitem');
    const firstItem = treeItems[0];
    const lastItem = treeItems[treeItems.length - 1];

    firstItem.focus();
    fireEvent.keyDown(firstItem, { key: 'End' });
    expect(document.activeElement).toBe(lastItem);

    fireEvent.keyDown(lastItem, { key: 'Home' });
    expect(document.activeElement).toBe(firstItem);
  });

  it('handles ArrowRight to expand directory and ArrowLeft to collapse directory', () => {
    render(<TestHarness />);

    const srcDir = screen.getAllByRole('treeitem').find((el) => el.textContent?.includes('src'))!;
    expect(srcDir.getAttribute('aria-expanded')).toBe('false');

    // Press ArrowRight to expand
    fireEvent.keyDown(srcDir, { key: 'ArrowRight' });
    expect(srcDir.getAttribute('aria-expanded')).toBe('true');

    // Children are now rendered
    const childrenItems = screen.getAllByRole('treeitem');
    expect(childrenItems.length).toBe(4); // src, index.ts, utils.ts, package.json

    // Press ArrowLeft to collapse
    fireEvent.keyDown(srcDir, { key: 'ArrowLeft' });
    expect(srcDir.getAttribute('aria-expanded')).toBe('false');
  });

  it('triggers file selection when a file node is clicked', () => {
    const handleFileClick = vi.fn();
    render(<TestHarness onFileClick={handleFileClick} />);

    const pkgFile = screen.getAllByRole('treeitem').find((el) => el.textContent?.includes('package.json'))!;
    fireEvent.click(pkgFile);
    expect(handleFileClick).toHaveBeenCalledWith('package.json');
  });
});
