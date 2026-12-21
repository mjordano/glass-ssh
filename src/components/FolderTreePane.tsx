import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  FolderSync,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { tauriApi } from '../services/tauriApi';
import type { RemoteEntry } from '../types';

export interface FolderTreePaneProps {
  sessionId: string;
  currentPath: string;
  onCdToPath: (path: string) => void;
  onSyncScpPath: (path: string) => void;
}

function getParentPath(path: string): string {
  if (!path || path === '/') return '/';
  const cleaned = path.replace(/\/+$/, '');
  const idx = cleaned.lastIndexOf('/');
  if (idx <= 0) return '/';
  return cleaned.slice(0, idx);
}

export const FolderTreePane: React.FC<FolderTreePaneProps> = ({
  sessionId,
  currentPath,
  onCdToPath,
  onSyncScpPath,
}) => {
  const [rootPath, setRootPath] = useState<string>(currentPath || '/');
  const [childrenByPath, setChildrenByPath] = useState<Record<string, RemoteEntry[]>>({});
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set([currentPath || '/']));
  const [loadingPaths, setLoadingPaths] = useState<Set<string>>(() => new Set());
  const [showHidden, setShowHidden] = useState(false);
  const [selectedPath, setSelectedPath] = useState<string>(currentPath || '/');
  const [error, setError] = useState<string | null>(null);

  const loadDirectory = useCallback(
    async (dirPath: string) => {
      setLoadingPaths((prev) => {
        const next = new Set(prev);
        next.add(dirPath);
        return next;
      });
      setError(null);
      try {
        const entries = await tauriApi.sftpList(sessionId, dirPath);
        const dirs = entries
          .filter((e) => e.isDir)
          .sort((a, b) => a.name.localeCompare(b.name));
        setChildrenByPath((prev) => ({ ...prev, [dirPath]: dirs }));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to list folders');
      } finally {
        setLoadingPaths((prev) => {
          const next = new Set(prev);
          next.delete(dirPath);
          return next;
        });
      }
    },
    [sessionId]
  );

  useEffect(() => {
    void loadDirectory(rootPath);
  }, [loadDirectory, rootPath]);

  useEffect(() => {
    if (currentPath && currentPath !== selectedPath) {
      setSelectedPath(currentPath);
    }
  }, [currentPath, selectedPath]);

  const handleRefresh = useCallback(async () => {
    await loadDirectory(rootPath);
    const expandedList = Array.from(expanded).filter((p) => p !== rootPath);
    await Promise.all(expandedList.map((p) => loadDirectory(p)));
  }, [expanded, loadDirectory, rootPath]);

  const handleGoUp = () => {
    const parent = getParentPath(rootPath);
    if (parent !== rootPath) {
      setRootPath(parent);
      setExpanded((prev) => {
        const next = new Set(prev);
        next.add(parent);
        return next;
      });
    }
  };

  const toggleExpand = (path: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const isCurrentlyExpanded = expanded.has(path);
    setExpanded((prev) => {
      const next = new Set(prev);
      if (isCurrentlyExpanded) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
    if (!isCurrentlyExpanded && !childrenByPath[path]) {
      void loadDirectory(path);
    }
  };

  const handleSelectFolder = (path: string) => {
    setSelectedPath(path);
    onCdToPath(path);
  };

  const renderNodes = (parentPath: string, depth: number): React.ReactNode => {
    const rawChildren = childrenByPath[parentPath] ?? [];
    const visibleChildren = showHidden
      ? rawChildren
      : rawChildren.filter((entry) => !entry.name.startsWith('.'));

    if (loadingPaths.has(parentPath) && rawChildren.length === 0) {
      return (
        <div
          style={{
            paddingLeft: `${12 + depth * 14}px`,
            paddingTop: '4px',
            paddingBottom: '4px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '11px',
            color: 'rgba(255,255,255,0.45)',
          }}
        >
          <Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} />
          <span>Loading...</span>
        </div>
      );
    }

    if (visibleChildren.length === 0) {
      return null;
    }

    return visibleChildren.map((entry) => {
      const isExpanded = expanded.has(entry.path);
      const isSelected = selectedPath === entry.path;
      const isLoading = loadingPaths.has(entry.path);

      return (
        <div key={entry.path}>
          <div
            onClick={() => handleSelectFolder(entry.path)}
            title={`Click to cd "${entry.path}"`}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '4px',
              padding: '4px 6px',
              paddingLeft: `${8 + depth * 14}px`,
              borderRadius: '7px',
              cursor: 'pointer',
              background: isSelected
                ? 'rgba(56, 189, 248, 0.16)'
                : 'transparent',
              border: isSelected
                ? '1px solid rgba(56, 189, 248, 0.3)'
                : '1px solid transparent',
              color: isSelected
                ? 'rgba(255, 255, 255, 0.96)'
                : 'rgba(255, 255, 255, 0.78)',
              fontSize: '12px',
              transition: 'background 0.15s ease',
            }}
            onMouseEnter={(e) => {
              if (!isSelected) {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.06)';
              }
            }}
            onMouseLeave={(e) => {
              if (!isSelected) {
                e.currentTarget.style.background = 'transparent';
              }
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                minWidth: 0,
                flex: 1,
              }}
            >
              <button
                type="button"
                onClick={(e) => toggleExpand(entry.path, e)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '16px',
                  height: '16px',
                  padding: 0,
                  border: 'none',
                  background: 'transparent',
                  color: 'rgba(255,255,255,0.55)',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {isLoading ? (
                  <Loader2 size={11} style={{ animation: 'spin 1s linear infinite' }} />
                ) : isExpanded ? (
                  <ChevronDown size={13} />
                ) : (
                  <ChevronRight size={13} />
                )}
              </button>

              {isExpanded ? (
                <FolderOpen size={14} style={{ color: '#38bdf8', flexShrink: 0 }} />
              ) : (
                <Folder size={14} style={{ color: '#7dd3fc', flexShrink: 0 }} />
              )}

              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {entry.name}
              </span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSyncScpPath(entry.path);
              }}
              title={`Sync SCP pane to ${entry.path}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '2px 4px',
                borderRadius: '5px',
                border: '1px solid rgba(255,255,255,0.1)',
                background: 'rgba(255,255,255,0.05)',
                color: 'rgba(255,255,255,0.65)',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <FolderSync size={11} />
            </button>
          </div>

          {isExpanded && renderNodes(entry.path, depth + 1)}
        </div>
      );
    });
  };

  return (
    <div
      className="folder-tree-pane"
      style={{
        width: '230px',
        minWidth: '185px',
        maxWidth: '280px',
        display: 'flex',
        flexDirection: 'column',
        borderRight: '1px solid var(--glass-border)',
        background: 'rgba(var(--glass-surface-rgb), 0.52)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 10px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
        }}
      >
        <span
          style={{
            fontSize: '11px',
            fontWeight: 700,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            color: 'rgba(255, 255, 255, 0.65)',
          }}
        >
          Folder Tree
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <button
            type="button"
            onClick={handleGoUp}
            disabled={rootPath === '/'}
            title="Parent Folder (..)"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '4px',
              borderRadius: '6px',
              border: '1px solid rgba(255,255,255,0.1)',
              background: 'rgba(255,255,255,0.05)',
              color: 'rgba(255,255,255,0.75)',
              cursor: rootPath === '/' ? 'not-allowed' : 'pointer',
              opacity: rootPath === '/' ? 0.4 : 1,
            }}
          >
            <ArrowUp size={12} />
          </button>

          <button
            type="button"
            onClick={() => setShowHidden((v) => !v)}
            title={showHidden ? 'Hide .dotfiles' : 'Show .dotfiles'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '4px',
              borderRadius: '6px',
              border: '1px solid rgba(255,255,255,0.1)',
              background: showHidden
                ? 'rgba(56, 189, 248, 0.18)'
                : 'rgba(255,255,255,0.05)',
              color: showHidden ? '#7dd3fc' : 'rgba(255,255,255,0.75)',
              cursor: 'pointer',
            }}
          >
            {showHidden ? <Eye size={12} /> : <EyeOff size={12} />}
          </button>

          <button
            type="button"
            onClick={() => void handleRefresh()}
            title="Refresh Folder Tree"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '4px',
              borderRadius: '6px',
              border: '1px solid rgba(255,255,255,0.1)',
              background: 'rgba(255,255,255,0.05)',
              color: 'rgba(255,255,255,0.75)',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={12} />
          </button>
        </div>
      </div>

      {/* Current Path Badge */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '6px',
          padding: '6px 10px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          background: 'rgba(0, 0, 0, 0.16)',
        }}
      >
        <span
          title={selectedPath}
          style={{
            fontSize: '11px',
            fontFamily: 'monospace',
            color: '#7dd3fc',
            background: 'rgba(56, 189, 248, 0.12)',
            border: '1px solid rgba(56, 189, 248, 0.25)',
            borderRadius: '9999px',
            padding: '2px 8px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            flex: 1,
          }}
        >
          {selectedPath}
        </span>

        <button
          type="button"
          onClick={() => onSyncScpPath(selectedPath)}
          title="Sync SCP pane to current path"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 6px',
            borderRadius: '6px',
            border: '1px solid rgba(255,255,255,0.14)',
            background: 'rgba(255,255,255,0.07)',
            color: 'rgba(255,255,255,0.85)',
            fontSize: '10px',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <FolderSync size={11} />
          <span>Sync</span>
        </button>
      </div>

      {/* Tree Body */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '6px',
        }}
      >
        {error ? (
          <div
            style={{
              padding: '8px',
              fontSize: '11px',
              color: '#fca5a5',
              background: 'rgba(248, 113, 113, 0.1)',
              borderRadius: '8px',
              border: '1px solid rgba(248, 113, 113, 0.25)',
            }}
          >
            {error}
          </div>
        ) : (
          <>
            {/* Root Node */}
            <div
              onClick={() => handleSelectFolder(rootPath)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 8px',
                borderRadius: '7px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: 600,
                color: 'rgba(255,255,255,0.9)',
                background:
                  selectedPath === rootPath ? 'rgba(56, 189, 248, 0.16)' : 'transparent',
              }}
            >
              <FolderOpen size={14} style={{ color: '#38bdf8', flexShrink: 0 }} />
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {rootPath}
              </span>
            </div>
            {renderNodes(rootPath, 1)}
          </>
        )}
      </div>
    </div>
  );
};
