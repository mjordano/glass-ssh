import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Check,
  ChevronRight,
  Download,
  File,
  FileArchive,
  FileCode,
  FileImage,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { RemoteEntry, SftpProgressEvent } from '../types';
import { isTauri, tauriApi } from '../services/tauriApi';

export interface ScpPaneProps {
  sessionId: string;
  currentPath: string;
  onOpenEditor: (entry: RemoteEntry) => void;
  onNavigate?: (path: string) => void;
}

function normalizePosixPath(raw: string): string {
  if (!raw || !raw.trim()) return '/';
  const cleaned = raw.replace(/\/+/g, '/');
  if (cleaned.length > 1 && cleaned.endsWith('/')) {
    return cleaned.slice(0, -1);
  }
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
}

function joinPosixPath(base: string, name: string): string {
  const normBase = normalizePosixPath(base);
  const cleanName = name.replace(/^\/+/, '');
  if (!cleanName) return normBase;
  return normBase === '/' ? `/${cleanName}` : `${normBase}/${cleanName}`;
}

function getParentPath(path: string): string {
  const norm = normalizePosixPath(path);
  if (norm === '/') return '/';
  const idx = norm.lastIndexOf('/');
  if (idx <= 0) return '/';
  return norm.slice(0, idx);
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let val = bytes / 1024;
  let unitIdx = 0;
  while (val >= 1024 && unitIdx < units.length - 1) {
    val /= 1024;
    unitIdx += 1;
  }
  return `${val >= 10 ? val.toFixed(0) : val.toFixed(1)} ${units[unitIdx]}`;
}

function getFileIcon(entry: RemoteEntry): React.ReactNode {
  if (entry.isDir) {
    return <Folder size={15} className="shrink-0" style={{ color: 'var(--accent-color, #38bdf8)' }} />;
  }
  const lower = entry.name.toLowerCase();
  if (
    /\.(ts|tsx|js|jsx|rs|py|go|java|c|cpp|h|sh|bash|zsh|json|ya?ml|toml|xml|css|scss|html|sql)$/.test(
      lower
    )
  ) {
    return <FileCode size={15} className="shrink-0" style={{ color: '#a78bfa' }} />;
  }
  if (/\.(zip|tar|gz|tgz|bz2|xz|7z|rar)$/.test(lower)) {
    return <FileArchive size={15} className="shrink-0" style={{ color: '#fbbf24' }} />;
  }
  if (/\.(png|jpe?g|gif|svg|webp|ico|bmp)$/.test(lower)) {
    return <FileImage size={15} className="shrink-0" style={{ color: '#34d399' }} />;
  }
  if (/\.(md|txt|log|conf|ini|env.*|csv)$/.test(lower) || lower.startsWith('.env')) {
    return <FileText size={15} className="shrink-0" style={{ color: '#94a3b8' }} />;
  }
  return <File size={15} className="shrink-0" style={{ color: 'rgba(255,255,255,0.65)' }} />;
}

export const ScpPane: React.FC<ScpPaneProps> = ({
  sessionId,
  currentPath,
  onOpenEditor,
  onNavigate,
}) => {
  const [activePath, setActivePath] = useState<string>(() =>
    normalizePosixPath(currentPath || '/')
  );
  const [entries, setEntries] = useState<RemoteEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // New folder inline state
  const [creatingFolder, setCreatingFolder] = useState<boolean>(false);
  const [newFolderName, setNewFolderName] = useState<string>('');

  // Rename inline state
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState<string>('');

  // Delete confirmation state
  const [confirmDeletePath, setConfirmDeletePath] = useState<string | null>(null);

  // Drag & drop state
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false);
  const dragDepthRef = useRef<number>(0);

  // Transfer progress state
  const [transferProgress, setTransferProgress] = useState<SftpProgressEvent | null>(null);
  const progressClearTimerRef = useRef<number | null>(null);

  // Hidden browser file input fallback
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Keep latest activePath accessible to async Tauri drop listener
  const activePathRef = useRef<string>(activePath);
  activePathRef.current = activePath;

  const fetchDirectory = useCallback(
    async (targetPath: string) => {
      const normalized = normalizePosixPath(targetPath);
      setLoading(true);
      setError(null);
      try {
        const list = await tauriApi.sftpList(sessionId, normalized);
        setEntries(list);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoading(false);
      }
    },
    [sessionId]
  );

  // Sync when external currentPath prop changes
  useEffect(() => {
    const normalized = normalizePosixPath(currentPath || '/');
    setActivePath(normalized);
    fetchDirectory(normalized);
  }, [currentPath, sessionId, fetchDirectory]);

  const navigateTo = useCallback(
    (nextPath: string) => {
      const normalized = normalizePosixPath(nextPath);
      setActivePath(normalized);
      setConfirmDeletePath(null);
      setRenamingPath(null);
      onNavigate?.(normalized);
      fetchDirectory(normalized);
    },
    [fetchDirectory, onNavigate]
  );

  // Subscribe to SFTP transfer progress events
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let disposed = false;

    tauriApi
      .onSftpProgress((event) => {
        if (disposed || event.sessionId !== sessionId) return;
        setTransferProgress(event);
        if (progressClearTimerRef.current !== null) {
          window.clearTimeout(progressClearTimerRef.current);
          progressClearTimerRef.current = null;
        }
        if (event.totalBytes > 0 && event.bytesTransferred >= event.totalBytes) {
          progressClearTimerRef.current = window.setTimeout(() => {
            setTransferProgress(null);
          }, 2200);
        }
      })
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlisten = fn;
        }
      })
      .catch(() => {
        // Ignore listener errors in non-Tauri environments
      });

    return () => {
      disposed = true;
      if (progressClearTimerRef.current !== null) {
        window.clearTimeout(progressClearTimerRef.current);
      }
      unlisten?.();
    };
  }, [sessionId]);

  const uploadLocalPaths = useCallback(
    async (localPaths: string[]) => {
      if (localPaths.length === 0) return;
      setError(null);
      const targetDir = activePathRef.current;
      try {
        for (const localPath of localPaths) {
          const fileName = localPath.split(/[\\/]/).pop() || 'upload.bin';
          const remoteTarget = joinPosixPath(targetDir, fileName);
          await tauriApi.sftpUpload(sessionId, localPath, remoteTarget);
        }
        await fetchDirectory(targetDir);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [sessionId, fetchDirectory]
  );

  // Subscribe to Tauri native drag-and-drop events when running in Tauri
  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    let disposed = false;

    import('@tauri-apps/api/webview')
      .then(({ getCurrentWebview }) =>
        getCurrentWebview().onDragDropEvent((event) => {
          if (disposed) return;
          const payload = event.payload;
          if (payload.type === 'enter' || payload.type === 'over') {
            setIsDraggingOver(true);
          } else if (payload.type === 'leave') {
            setIsDraggingOver(false);
          } else if (payload.type === 'drop') {
            setIsDraggingOver(false);
            if (payload.paths && payload.paths.length > 0) {
              void uploadLocalPaths(payload.paths);
            }
          }
        })
      )
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlisten = fn;
        }
      })
      .catch(() => {
        // Fallback to HTML5 drag-and-drop
      });

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [uploadLocalPaths]);

  // HTML5 drag-over / drop handlers (works in browser preview & non-native drops)
  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDraggingOver(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDraggingOver) {
      setIsDraggingOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingOver(false);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDraggingOver(false);

    const files = Array.from(e.dataTransfer.files || []);
    if (files.length === 0) return;

    const paths = files.map((file) => {
      const withPath = file as File & { path?: string };
      return withPath.path || file.name;
    });
    await uploadLocalPaths(paths);
  };

  const handleUploadClick = async () => {
    if (isTauri()) {
      try {
        const { open } = await import('@tauri-apps/plugin-dialog');
        const selected = await open({
          multiple: true,
          directory: false,
          title: 'Select file(s) to upload via SCP',
        });
        if (!selected) return;
        const paths = Array.isArray(selected) ? selected : [selected];
        await uploadLocalPaths(paths);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    fileInputRef.current?.click();
  };

  const handleBrowserFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    await uploadLocalPaths(files.map((f) => f.name));
  };

  const handleDownload = async (entry: RemoteEntry) => {
    if (entry.isDir) return;
    setError(null);
    try {
      let localTarget = entry.name;
      if (isTauri()) {
        const { save } = await import('@tauri-apps/plugin-dialog');
        const chosen = await save({
          defaultPath: entry.name,
          title: `Download ${entry.name}`,
        });
        if (!chosen) return;
        localTarget = chosen;
      }
      await tauriApi.sftpDownload(sessionId, entry.path, localTarget);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    setError(null);
    try {
      await tauriApi.sftpMkdir(sessionId, joinPosixPath(activePath, trimmed));
      setNewFolderName('');
      setCreatingFolder(false);
      await fetchDirectory(activePath);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const startRename = (entry: RemoteEntry) => {
    setConfirmDeletePath(null);
    setRenamingPath(entry.path);
    setRenameValue(entry.name);
  };

  const submitRename = async (entry: RemoteEntry) => {
    const trimmed = renameValue.trim();
    if (!trimmed || trimmed === entry.name) {
      setRenamingPath(null);
      return;
    }
    setError(null);
    try {
      const targetPath = joinPosixPath(getParentPath(entry.path), trimmed);
      await tauriApi.sftpRename(sessionId, entry.path, targetPath);
      setRenamingPath(null);
      await fetchDirectory(activePath);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDelete = async (entry: RemoteEntry) => {
    setError(null);
    try {
      await tauriApi.sftpDelete(sessionId, entry.path, entry.isDir);
      setConfirmDeletePath(null);
      await fetchDirectory(activePath);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const breadcrumbs = useMemo(() => {
    const parts = activePath.split('/').filter(Boolean);
    const items: Array<{ label: string; path: string }> = [{ label: '/', path: '/' }];
    let acc = '';
    for (const part of parts) {
      acc += `/${part}`;
      items.push({ label: part, path: acc });
    }
    return items;
  }, [activePath]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? entries.filter((item) => item.name.toLowerCase().includes(q))
      : [...entries];
    list.sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
    return list;
  }, [entries, searchQuery]);

  const progressPercent = useMemo(() => {
    if (!transferProgress || transferProgress.totalBytes <= 0) return 0;
    return Math.min(
      100,
      Math.round((transferProgress.bytesTransferred / transferProgress.totalBytes) * 100)
    );
  }, [transferProgress]);

  return (
    <div
      className="glass-panel"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        borderRadius: '14px',
        background: 'rgba(15, 23, 42, var(--glass-opacity, 0.56))',
        backdropFilter: 'blur(var(--glass-blur, 24px)) saturate(180%)',
        WebkitBackdropFilter: 'blur(var(--glass-blur, 24px)) saturate(180%)',
        border: '1px solid rgba(255, 255, 255, 0.16)',
        boxShadow:
          'inset 0 1px 0 rgba(255, 255, 255, 0.24), 0 12px 36px rgba(0, 0, 0, 0.28)',
      }}
    >
      {/* Hidden browser file picker fallback */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        style={{ display: 'none' }}
        onChange={handleBrowserFileChange}
      />

      {/* Header & Toolbar */}
      <div
        style={{
          padding: '10px 12px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <FolderOpen size={15} style={{ color: 'var(--accent-color, #38bdf8)' }} />
            <span
              style={{
                fontSize: '12px',
                fontWeight: 600,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                color: 'rgba(255, 255, 255, 0.9)',
              }}
            >
              SCP Files
            </span>
            <span
              style={{
                fontSize: '11px',
                padding: '1px 7px',
                borderRadius: '999px',
                background: 'rgba(255, 255, 255, 0.08)',
                color: 'rgba(255, 255, 255, 0.65)',
              }}
            >
              {filteredEntries.length}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              type="button"
              className="glass-btn"
              title="Go Up (..)"
              disabled={activePath === '/'}
              onClick={() => navigateTo(getParentPath(activePath))}
              style={iconBtnStyle(activePath === '/')}
            >
              <ArrowUp size={14} />
            </button>
            <button
              type="button"
              className="glass-btn"
              title="Refresh Directory"
              onClick={() => fetchDirectory(activePath)}
              style={iconBtnStyle(false)}
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              className="glass-btn"
              title="New Folder"
              onClick={() => {
                setCreatingFolder((prev) => !prev);
                setNewFolderName('');
              }}
              style={iconBtnStyle(false)}
            >
              <FolderPlus size={14} />
            </button>
            <button
              type="button"
              className="glass-btn"
              title="Upload File(s)"
              onClick={handleUploadClick}
              style={{
                ...iconBtnStyle(false),
                padding: '5px 9px',
                gap: '5px',
                background: 'rgba(56, 189, 248, 0.18)',
                borderColor: 'rgba(56, 189, 248, 0.35)',
                color: '#e0f2fe',
                fontSize: '11px',
                fontWeight: 600,
              }}
            >
              <Upload size={13} />
              <span>Upload</span>
            </button>
          </div>
        </div>

        {/* Breadcrumb Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '2px',
            overflowX: 'auto',
            padding: '4px 8px',
            borderRadius: '8px',
            background: 'rgba(0, 0, 0, 0.24)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            scrollbarWidth: 'none',
          }}
        >
          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1;
            return (
              <React.Fragment key={crumb.path}>
                {index > 0 && (
                  <ChevronRight
                    size={12}
                    style={{ color: 'rgba(255, 255, 255, 0.35)', flexShrink: 0 }}
                  />
                )}
                <button
                  type="button"
                  onClick={() => navigateTo(crumb.path)}
                  style={{
                    background: isLast ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                    border: 'none',
                    borderRadius: '5px',
                    padding: '2px 6px',
                    fontSize: '11px',
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                    color: isLast ? '#ffffff' : 'rgba(255, 255, 255, 0.68)',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  {crumb.label}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {/* Search / Filter */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Search
            size={13}
            style={{
              position: 'absolute',
              left: '10px',
              color: 'rgba(255, 255, 255, 0.45)',
              pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            className="glass-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter files & folders..."
            style={{
              width: '100%',
              padding: '6px 28px 6px 30px',
              fontSize: '12px',
              borderRadius: '8px',
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              color: '#f8fafc',
              outline: 'none',
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              title="Clear filter"
              style={{
                position: 'absolute',
                right: '8px',
                background: 'transparent',
                border: 'none',
                color: 'rgba(255, 255, 255, 0.5)',
                cursor: 'pointer',
                display: 'flex',
                padding: '2px',
              }}
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Inline New Folder Form */}
        {creatingFolder && (
          <form
            onSubmit={handleCreateFolder}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 8px',
              borderRadius: '8px',
              background: 'rgba(56, 189, 248, 0.08)',
              border: '1px solid rgba(56, 189, 248, 0.28)',
            }}
          >
            <FolderPlus size={14} style={{ color: 'var(--accent-color, #38bdf8)' }} />
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="New folder name..."
              style={{
                flex: 1,
                minWidth: 0,
                background: 'transparent',
                border: 'none',
                color: '#ffffff',
                fontSize: '12px',
                outline: 'none',
              }}
            />
            <button type="submit" style={miniActionBtn('#34d399')} title="Create">
              <Check size={13} />
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatingFolder(false);
                setNewFolderName('');
              }}
              style={miniActionBtn('rgba(255,255,255,0.6)')}
              title="Cancel"
            >
              <X size={13} />
            </button>
          </form>
        )}
      </div>

      {/* Error Banner */}
      {error && (
        <div
          style={{
            margin: '8px 10px 0',
            padding: '7px 10px',
            borderRadius: '8px',
            background: 'rgba(239, 68, 68, 0.16)',
            border: '1px solid rgba(239, 68, 68, 0.38)',
            color: '#fecaca',
            fontSize: '11.5px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            <AlertCircle size={14} style={{ flexShrink: 0 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {error}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setError(null)}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#fecaca',
              cursor: 'pointer',
              display: 'flex',
            }}
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* File & Folder List */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '8px',
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
        }}
      >
        {loading && entries.length === 0 ? (
          <div style={emptyStateStyle}>Loading remote directory...</div>
        ) : filteredEntries.length === 0 ? (
          <div style={emptyStateStyle}>
            {searchQuery
              ? `No entries matching "${searchQuery}"`
              : 'Directory is empty. Drop files here to upload.'}
          </div>
        ) : (
          filteredEntries.map((entry) => {
            const isRenaming = renamingPath === entry.path;
            const isConfirmingDelete = confirmDeletePath === entry.path;

            return (
              <div
                key={entry.path}
                onDoubleClick={() => {
                  if (isRenaming || isConfirmingDelete) return;
                  if (entry.isDir) {
                    navigateTo(entry.path);
                  } else {
                    onOpenEditor(entry);
                  }
                }}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  padding: '7px 9px',
                  borderRadius: '10px',
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  transition: 'background 150ms ease, border-color 150ms ease',
                  cursor: entry.isDir ? 'pointer' : 'default',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  {/* Icon + Name */}
                  <div
                    onClick={() => {
                      if (!isRenaming && entry.isDir) {
                        navigateTo(entry.path);
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      minWidth: 0,
                      flex: 1,
                    }}
                  >
                    {getFileIcon(entry)}
                    {isRenaming ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void submitRename(entry);
                        }}
                        style={{ display: 'flex', alignItems: 'center', gap: '4px', flex: 1 }}
                      >
                        <input
                          type="text"
                          autoFocus
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') setRenamingPath(null);
                          }}
                          style={{
                            flex: 1,
                            minWidth: 0,
                            padding: '2px 6px',
                            borderRadius: '5px',
                            background: 'rgba(0, 0, 0, 0.35)',
                            border: '1px solid rgba(56, 189, 248, 0.5)',
                            color: '#ffffff',
                            fontSize: '12px',
                            outline: 'none',
                          }}
                        />
                        <button type="submit" style={miniActionBtn('#34d399')} title="Save Name">
                          <Check size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingPath(null)}
                          style={miniActionBtn('rgba(255,255,255,0.6)')}
                          title="Cancel"
                        >
                          <X size={12} />
                        </button>
                      </form>
                    ) : (
                      <span
                        title={entry.path}
                        style={{
                          fontSize: '12.5px',
                          fontWeight: entry.isDir ? 600 : 400,
                          color: 'rgba(255, 255, 255, 0.92)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {entry.name}
                      </span>
                    )}
                  </div>

                  {/* Row Actions */}
                  {!isRenaming && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}>
                      {entry.isDir ? (
                        <button
                          type="button"
                          title="Open Folder"
                          onClick={() => navigateTo(entry.path)}
                          style={rowActionBtnStyle}
                        >
                          <FolderOpen size={13} />
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            title="Preview / Edit File"
                            onClick={() => onOpenEditor(entry)}
                            style={rowActionBtnStyle}
                          >
                            <FileCode size={13} />
                          </button>
                          <button
                            type="button"
                            title="Download File"
                            onClick={() => handleDownload(entry)}
                            style={rowActionBtnStyle}
                          >
                            <Download size={13} />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        title="Rename"
                        onClick={() => startRename(entry)}
                        style={rowActionBtnStyle}
                      >
                        <Pencil size={13} />
                      </button>

                      {isConfirmingDelete ? (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '3px',
                            marginLeft: '2px',
                            padding: '1px 5px',
                            borderRadius: '6px',
                            background: 'rgba(239, 68, 68, 0.2)',
                            border: '1px solid rgba(239, 68, 68, 0.45)',
                          }}
                        >
                          <span style={{ fontSize: '10px', color: '#fecaca' }}>Del?</span>
                          <button
                            type="button"
                            title="Confirm Delete"
                            onClick={() => handleDelete(entry)}
                            style={miniActionBtn('#f87171')}
                          >
                            <Check size={12} />
                          </button>
                          <button
                            type="button"
                            title="Cancel Delete"
                            onClick={() => setConfirmDeletePath(null)}
                            style={miniActionBtn('rgba(255,255,255,0.7)')}
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          title="Delete"
                          onClick={() => setConfirmDeletePath(entry.path)}
                          style={{ ...rowActionBtnStyle, color: 'rgba(248, 113, 113, 0.85)' }}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Metadata row: size, permissions, modified */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    paddingLeft: '23px',
                    fontSize: '10.5px',
                    color: 'rgba(255, 255, 255, 0.48)',
                  }}
                >
                  <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
                    {entry.permissions}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>{entry.isDir ? '—' : formatBytes(entry.size)}</span>
                    <span>{entry.modified}</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Live SFTP Transfer Progress Bar */}
      {transferProgress && (
        <div
          style={{
            margin: '0 10px 10px',
            padding: '8px 10px',
            borderRadius: '10px',
            background: 'rgba(15, 23, 42, 0.82)',
            border: '1px solid rgba(56, 189, 248, 0.35)',
            boxShadow: '0 6px 20px rgba(0, 0, 0, 0.25)',
            display: 'flex',
            flexDirection: 'column',
            gap: '5px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '11px',
              color: '#e0f2fe',
            }}
          >
            <span
              style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                fontWeight: 500,
              }}
            >
              {transferProgress.operation === 'upload' ? 'Uploading' : 'Downloading'}{' '}
              {transferProgress.fileName}
            </span>
            <span style={{ flexShrink: 0, marginLeft: '8px', color: 'rgba(255,255,255,0.7)' }}>
              {formatBytes(transferProgress.bytesTransferred)} /{' '}
              {formatBytes(transferProgress.totalBytes)} ({progressPercent}%)
            </span>
          </div>
          <div
            style={{
              height: '5px',
              width: '100%',
              borderRadius: '999px',
              background: 'rgba(255, 255, 255, 0.12)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${progressPercent}%`,
                borderRadius: '999px',
                background: 'var(--accent-color, #38bdf8)',
                transition: 'width 150ms ease',
              }}
            />
          </div>
        </div>
      )}

      {/* Glowing Liquid Glass Drag-and-Drop Overlay */}
      {isDraggingOver && (
        <div
          style={{
            position: 'absolute',
            inset: '8px',
            zIndex: 20,
            borderRadius: '12px',
            background: 'rgba(15, 23, 42, 0.68)',
            backdropFilter: 'blur(16px) saturate(180%)',
            WebkitBackdropFilter: 'blur(16px) saturate(180%)',
            border: '2px dashed var(--accent-color, #38bdf8)',
            boxShadow:
              '0 0 32px rgba(56, 189, 248, 0.35), inset 0 0 24px rgba(56, 189, 248, 0.18)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            pointerEvents: 'none',
            padding: '16px',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: '999px',
              background: 'rgba(56, 189, 248, 0.2)',
              border: '1px solid rgba(56, 189, 248, 0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-color, #38bdf8)',
            }}
          >
            <Upload size={22} />
          </div>
          <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#ffffff' }}>
            Drop files to upload via SCP
          </div>
          <div
            style={{
              fontSize: '11.5px',
              color: 'rgba(255, 255, 255, 0.7)',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
              wordBreak: 'break-all',
            }}
          >
            Target: {activePath}
          </div>
        </div>
      )}
    </div>
  );
};

function iconBtnStyle(disabled: boolean): React.CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '5px 7px',
    borderRadius: '8px',
    background: 'rgba(255, 255, 255, 0.08)',
    border: '1px solid rgba(255, 255, 255, 0.14)',
    color: disabled ? 'rgba(255, 255, 255, 0.3)' : 'rgba(255, 255, 255, 0.85)',
    cursor: disabled ? 'not-allowed' : 'pointer',
  };
}

const rowActionBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '4px',
  borderRadius: '6px',
  background: 'transparent',
  border: 'none',
  color: 'rgba(255, 255, 255, 0.65)',
  cursor: 'pointer',
};

function miniActionBtn(color: string): React.CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '2px',
    background: 'transparent',
    border: 'none',
    color,
    cursor: 'pointer',
  };
}

const emptyStateStyle: React.CSSProperties = {
  margin: 'auto',
  padding: '24px 16px',
  textAlign: 'center',
  fontSize: '12.5px',
  color: 'rgba(255, 255, 255, 0.5)',
};

export default ScpPane;
