import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Clock,
  Cpu,
  FolderTree,
  HardDrive,
  MemoryStick,
  Network,
  Power,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { tauriApi } from '../services/tauriApi';
import type { HostProfile, ServerStats, SessionStatus } from '../types';

export interface ServerStatsStripProps {
  sessionId: string;
  host: HostProfile;
  status: SessionStatus;
  showTree?: boolean;
  onToggleTree?: () => void;
  onOpenTunnels: () => void;
  onOpenSettings: () => void;
  onDisconnect: () => void;
}

function getUsageColor(percent: number): string {
  if (percent >= 85) return '#f87171';
  if (percent >= 65) return '#fbbf24';
  return '#34d399';
}

function getStatusBadge(status: SessionStatus): { label: string; color: string } {
  switch (status) {
    case 'connected':
      return { label: 'Connected', color: '#34d399' };
    case 'connecting':
      return { label: 'Connecting', color: '#fbbf24' };
    case 'error':
      return { label: 'Error', color: '#f87171' };
    default:
      return { label: 'Disconnected', color: '#94a3b8' };
  }
}

export const ServerStatsStrip: React.FC<ServerStatsStripProps> = ({
  sessionId,
  host,
  status,
  showTree,
  onToggleTree,
  onOpenTunnels,
  onOpenSettings,
  onDisconnect,
}) => {
  const [stats, setStats] = useState<ServerStats | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchStats = useCallback(async () => {
    if (status !== 'connected') return;
    setLoading(true);
    try {
      const next = await tauriApi.sshExecStats(sessionId);
      setStats(next);
    } catch {
      // Keep last known stats if a transient poll fails
    } finally {
      setLoading(false);
    }
  }, [sessionId, status]);

  useEffect(() => {
    if (status !== 'connected') return;
    void fetchStats();
    const timer = window.setInterval(() => {
      void fetchStats();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [fetchStats, status]);

  const statusInfo = getStatusBadge(status);
  const memPercent =
    stats && stats.memTotalMb > 0
      ? Math.round((stats.memUsedMb / stats.memTotalMb) * 100)
      : 0;

  return (
    <div
      className="glass-panel-subtle server-stats-strip"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        padding: '6px 12px',
        borderBottom: '1px solid var(--glass-border)',
        background: 'rgba(var(--glass-surface-rgb), 0.62)',
        backdropFilter: 'blur(16px) saturate(160%)',
        WebkitBackdropFilter: 'blur(16px) saturate(160%)',
        fontSize: '12px',
        minHeight: '38px',
        flexWrap: 'wrap',
      }}
    >
      {/* Left: Host & Connection Badge */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
        {onToggleTree && (
          <button
            type="button"
            className="glass-btn server-stats-tree-toggle"
            onClick={onToggleTree}
            title={showTree ? 'Hide Folder Tree' : 'Show Folder Tree'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '4px 6px',
              borderRadius: '7px',
              border: '1px solid rgba(255,255,255,0.14)',
              background: showTree ? 'rgba(56, 189, 248, 0.18)' : 'rgba(255,255,255,0.06)',
              color: showTree ? '#7dd3fc' : 'rgba(255,255,255,0.75)',
              cursor: 'pointer',
            }}
          >
            <FolderTree size={14} />
          </button>
        )}

        <span
          style={{
            width: '8px',
            height: '8px',
            borderRadius: '9999px',
            backgroundColor: statusInfo.color,
            boxShadow: `0 0 8px ${statusInfo.color}`,
            flexShrink: 0,
          }}
          title={statusInfo.label}
        />

        <span
          style={{
            fontWeight: 600,
            color: 'rgba(255, 255, 255, 0.92)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            maxWidth: '180px',
          }}
          title={`${host.username}@${host.host}:${host.port}`}
        >
          {host.name}
        </span>

        <span
          className="server-stats-host-meta"
          style={{
            color: 'rgba(255, 255, 255, 0.5)',
            fontSize: '11px',
            fontFamily: 'monospace',
            whiteSpace: 'nowrap',
          }}
        >
          {host.username}@{host.host}:{host.port}
        </span>
      </div>

      {/* Center: Telemetry Metrics */}
      <div
        className="server-stats-metrics"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
          color: 'rgba(255, 255, 255, 0.82)',
        }}
      >
        <div
          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          title="CPU Usage"
        >
          <Cpu size={13} style={{ color: stats ? getUsageColor(stats.cpuPercent) : '#94a3b8' }} />
          <span style={{ color: 'rgba(255,255,255,0.55)' }}>CPU</span>
          <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
            {stats ? `${stats.cpuPercent.toFixed(1)}%` : '--'}
          </span>
        </div>

        <div
          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          title="Memory Used / Total"
        >
          <MemoryStick size={13} style={{ color: stats ? getUsageColor(memPercent) : '#94a3b8' }} />
          <span style={{ color: 'rgba(255,255,255,0.55)' }}>RAM</span>
          <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
            {stats ? `${stats.memUsedMb}/${stats.memTotalMb} MB` : '--'}
          </span>
        </div>

        <div
          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          title="Root Disk Usage"
        >
          <HardDrive size={13} style={{ color: stats ? getUsageColor(stats.diskPercent) : '#94a3b8' }} />
          <span style={{ color: 'rgba(255,255,255,0.55)' }}>Disk</span>
          <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
            {stats ? `${stats.diskPercent}%` : '--'}
          </span>
        </div>

        <div
          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          title="System Uptime"
        >
          <Clock size={13} style={{ color: '#7dd3fc' }} />
          <span style={{ color: 'rgba(255,255,255,0.55)' }}>Up</span>
          <span style={{ fontWeight: 500 }}>{stats ? stats.uptime : '--'}</span>
        </div>

        <div
          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          title="Load Average (1m, 5m, 15m)"
        >
          <Activity size={13} style={{ color: '#c4b5fd' }} />
          <span style={{ color: 'rgba(255,255,255,0.55)' }}>Load</span>
          <span style={{ fontWeight: 500, fontFamily: 'monospace', fontSize: '11px' }}>
            {stats ? stats.loadAvg : '--'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void fetchStats()}
          disabled={status !== 'connected' || loading}
          title="Refresh Server Stats"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '4px',
            borderRadius: '6px',
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.06)',
            color: 'rgba(255,255,255,0.8)',
            cursor: status === 'connected' ? 'pointer' : 'not-allowed',
            opacity: status === 'connected' ? 1 : 0.45,
          }}
        >
          <RefreshCw
            size={12}
            style={{
              animation: loading ? 'spin 1s linear infinite' : undefined,
            }}
          />
        </button>
      </div>

      {/* Right: Quick Session Actions */}
      <div className="server-stats-actions" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <button
          type="button"
          className="glass-btn"
          onClick={onOpenTunnels}
          title="Port Forwarding / Tunnels"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 8px',
            borderRadius: '7px',
            border: '1px solid rgba(255,255,255,0.14)',
            background: 'rgba(255,255,255,0.07)',
            color: 'rgba(255,255,255,0.88)',
            fontSize: '11px',
            cursor: 'pointer',
          }}
        >
          <Network size={12} />
          <span>Tunnels</span>
        </button>

        <button
          type="button"
          className="glass-btn"
          onClick={onOpenSettings}
          title="Appearance & Terminal Settings"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '4px 6px',
            borderRadius: '7px',
            border: '1px solid rgba(255,255,255,0.14)',
            background: 'rgba(255,255,255,0.07)',
            color: 'rgba(255,255,255,0.88)',
            cursor: 'pointer',
          }}
        >
          <Settings size={13} />
        </button>

        <button
          type="button"
          className="glass-btn"
          onClick={onDisconnect}
          title="Disconnect Session"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 8px',
            borderRadius: '7px',
            border: '1px solid rgba(248, 113, 113, 0.35)',
            background: 'rgba(248, 113, 113, 0.14)',
            color: '#fca5a5',
            fontSize: '11px',
            cursor: 'pointer',
          }}
        >
          <Power size={12} />
          <span>Disconnect</span>
        </button>
      </div>
    </div>
  );
};
