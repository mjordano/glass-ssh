import React, { useMemo, useState } from 'react';
import { Play, Plus, Terminal, X } from 'lucide-react';
import type { SnippetItem } from '../types';

export interface SnippetsBarProps {
  snippets: SnippetItem[];
  onExecuteSnippet: (command: string) => void;
  onSaveSnippet: (snippet: SnippetItem) => void;
  onDeleteSnippet: (id: string) => void;
}

export const SnippetsBar: React.FC<SnippetsBarProps> = ({
  snippets,
  onExecuteSnippet,
  onSaveSnippet,
  onDeleteSnippet,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState('');
  const [command, setCommand] = useState('');
  const [category, setCategory] = useState('General');

  const categories = useMemo(() => {
    const unique = new Set<string>();
    snippets.forEach((s) => {
      if (s.category) unique.add(s.category);
    });
    return ['All', ...Array.from(unique)];
  }, [snippets]);

  const filteredSnippets = useMemo(() => {
    if (selectedCategory === 'All') return snippets;
    return snippets.filter((s) => s.category === selectedCategory);
  }, [selectedCategory, snippets]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedCmd = command.trim();
    if (!trimmedName || !trimmedCmd) return;

    onSaveSnippet({
      id: `snip-${Date.now()}`,
      name: trimmedName,
      command: trimmedCmd,
      category: category.trim() || 'General',
    });

    setName('');
    setCommand('');
    setCategory('General');
    setIsAdding(false);
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        padding: '8px 12px',
        borderTop: '1px solid var(--glass-border)',
        background: 'rgba(var(--glass-surface-rgb), 0.62)',
        backdropFilter: 'blur(16px) saturate(160%)',
        WebkitBackdropFilter: 'blur(16px) saturate(160%)',
      }}
    >
      {/* Inline Add Form */}
      {isAdding && (
        <form
          onSubmit={handleSubmit}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            flexWrap: 'wrap',
            padding: '6px 8px',
            borderRadius: '10px',
            background: 'rgba(0, 0, 0, 0.25)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
          }}
        >
          <input
            type="text"
            className="glass-input"
            placeholder="Snippet name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            style={{
              padding: '4px 8px',
              borderRadius: '6px',
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'rgba(255,255,255,0.06)',
              color: '#fff',
              fontSize: '12px',
              width: '130px',
            }}
          />
          <input
            type="text"
            className="glass-input"
            placeholder="Command (e.g. tail -f /var/log/syslog)"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            required
            style={{
              padding: '4px 8px',
              borderRadius: '6px',
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'rgba(255,255,255,0.06)',
              color: '#fff',
              fontSize: '12px',
              fontFamily: 'monospace',
              flex: 1,
              minWidth: '180px',
            }}
          />
          <input
            type="text"
            className="glass-input"
            placeholder="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            style={{
              padding: '4px 8px',
              borderRadius: '6px',
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'rgba(255,255,255,0.06)',
              color: '#fff',
              fontSize: '12px',
              width: '100px',
            }}
          />
          <button
            type="submit"
            style={{
              padding: '4px 10px',
              borderRadius: '6px',
              border: '1px solid rgba(56, 189, 248, 0.45)',
              background: 'rgba(56, 189, 248, 0.22)',
              color: '#e0f2fe',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setIsAdding(false)}
            style={{
              padding: '4px 8px',
              borderRadius: '6px',
              border: '1px solid rgba(255,255,255,0.14)',
              background: 'rgba(255,255,255,0.06)',
              color: 'rgba(255,255,255,0.75)',
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
        </form>
      )}

      {/* Main Snippets Strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          overflowX: 'auto',
          scrollbarWidth: 'thin',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            color: 'rgba(255,255,255,0.6)',
            fontSize: '11px',
            fontWeight: 600,
            flexShrink: 0,
          }}
        >
          <Terminal size={12} />
          <span>Snippets</span>
        </div>

        {/* Category Filter Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                style={{
                  padding: '2px 8px',
                  borderRadius: '9999px',
                  border: active
                    ? '1px solid rgba(56, 189, 248, 0.45)'
                    : '1px solid rgba(255, 255, 255, 0.1)',
                  background: active
                    ? 'rgba(56, 189, 248, 0.18)'
                    : 'rgba(255, 255, 255, 0.04)',
                  color: active ? '#7dd3fc' : 'rgba(255, 255, 255, 0.65)',
                  fontSize: '11px',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div
          style={{
            width: '1px',
            height: '16px',
            background: 'rgba(255,255,255,0.12)',
            flexShrink: 0,
          }}
        />

        {/* Snippet Execution Chips */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            flex: 1,
            minWidth: 0,
            overflowX: 'auto',
          }}
        >
          {filteredSnippets.map((snippet) => (
            <div
              key={snippet.id}
              onClick={() => onExecuteSnippet(snippet.command)}
              title={`${snippet.command}${snippet.description ? ` — ${snippet.description}` : ''}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '3px 8px',
                borderRadius: '9999px',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                background: 'rgba(255, 255, 255, 0.08)',
                color: 'rgba(255, 255, 255, 0.9)',
                fontSize: '11px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                transition: 'background 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(56, 189, 248, 0.2)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)';
              }}
            >
              <Play size={10} style={{ color: '#38bdf8', flexShrink: 0 }} />
              <span>{snippet.name}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteSnippet(snippet.id);
                }}
                title="Delete snippet"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '1px',
                  marginLeft: '2px',
                  border: 'none',
                  background: 'transparent',
                  color: 'rgba(255, 255, 255, 0.45)',
                  cursor: 'pointer',
                }}
              >
                <X size={11} />
              </button>
            </div>
          ))}
        </div>

        {/* + Add Button */}
        <button
          type="button"
          onClick={() => setIsAdding((v) => !v)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 9px',
            borderRadius: '9999px',
            border: '1px solid rgba(56, 189, 248, 0.35)',
            background: 'rgba(56, 189, 248, 0.14)',
            color: '#7dd3fc',
            fontSize: '11px',
            fontWeight: 600,
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <Plus size={12} />
          <span>Add</span>
        </button>
      </div>
    </div>
  );
};
