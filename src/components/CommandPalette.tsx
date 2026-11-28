import React, { useEffect, useMemo, useState } from 'react';
import { Command, FileCode2, Search, Sparkles } from 'lucide-react';
import type { FileTreeNode } from '../types';

export interface PaletteCommand {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  mode: 'files' | 'commands';
  tree: FileTreeNode[];
  commands: PaletteCommand[];
  onClose: () => void;
  onOpenFile: (path: string) => void;
}

function flattenFiles(nodes: FileTreeNode[]): string[] {
  const out: string[] = [];
  for (const n of nodes) {
    if (n.type === 'file') out.push(n.path);
    else if (n.children) out.push(...flattenFiles(n.children));
  }
  return out;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  mode,
  tree,
  commands,
  onClose,
  onOpenFile,
}) => {
  const [query, setQuery] = useState('');
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery(mode === 'commands' ? '>' : '');
      setIdx(0);
    }
  }, [open, mode]);

  const isCommandMode = query.startsWith('>');
  const cleanQ = (isCommandMode ? query.slice(1) : query).trim().toLowerCase();

  const items = useMemo(() => {
    if (isCommandMode) {
      return commands
        .filter((c) => !cleanQ || c.label.toLowerCase().includes(cleanQ) || c.category.toLowerCase().includes(cleanQ))
        .map((c) => ({ kind: 'cmd' as const, id: c.id, title: c.label, sub: c.category, shortcut: c.shortcut, cmd: c }));
    }
    return flattenFiles(tree)
      .filter((p) => !cleanQ || p.toLowerCase().includes(cleanQ))
      .slice(0, 40)
      .map((p) => ({ kind: 'file' as const, id: p, title: p.split('/').pop() || p, sub: p, shortcut: undefined, cmd: undefined }));
  }, [isCommandMode, cleanQ, commands, tree]);

  if (!open) return null;

  const activate = (item: (typeof items)[number]) => {
    onClose();
    if (item.kind === 'cmd' && item.cmd) item.cmd.run();
    else onOpenFile(item.id);
  };

  return (
    <div className="modal-backdrop palette-backdrop" onClick={onClose}>
      <div className="palette-box" onClick={(e) => e.stopPropagation()}>
        <div className="palette-input-row">
          {isCommandMode ? <Command size={15} /> : <Search size={15} />}
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setIdx((i) => Math.min(items.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && items[idx]) {
                e.preventDefault();
                activate(items[idx]);
              }
            }}
            placeholder='Type a filename or prefix with ">" for IDE commands...'
          />
        </div>
        <div className="palette-list">
          {items.length === 0 ? (
            <div className="palette-empty">No matching items found.</div>
          ) : (
            items.map((item, i) => (
              <button
                key={item.id}
                className={`palette-item ${i === idx ? 'selected' : ''}`}
                onMouseEnter={() => setIdx(i)}
                onClick={() => activate(item)}
              >
                {item.kind === 'cmd' ? <Sparkles size={13} /> : <FileCode2 size={13} />}
                <span className="palette-item-title">{item.title}</span>
                <span className="palette-item-sub">{item.sub}</span>
                {item.shortcut && <kbd className="palette-kbd">{item.shortcut}</kbd>}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
