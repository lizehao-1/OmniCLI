import { useId, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Folder } from 'lucide-react';
import type { TFunction } from 'i18next';

import { SIDEBAR_AGENTS } from '@/shared/constants';
import type { LLMProvider, Project, SessionWithProvider, SidebarAgentFilter } from '@/shared/types';
import { LLMProviderLogo } from '@/shared/ui';
import { cn } from '@/shared/utils';
import { createSessionViewModel, formatCompactAge, getAllSessions } from '@/modules/sidebar/utils/sidebarProjectFormatting';

type AgentRow = { project: Project; session: SessionWithProvider; title: string; time: string };

/** Used by SidebarContent to browse sessions across workspaces, grouped by the CLI that owns them. */
export function SidebarAgentGroups({ projects, filter, search, currentTime, selectedId, onProjectSelect, onSessionSelect, isLoading, t }: {
  projects: Project[];
  filter: SidebarAgentFilter;
  search: string;
  currentTime: Date;
  selectedId?: string;
  onProjectSelect: (project: Project) => void;
  onSessionSelect: (session: SessionWithProvider, projectId: string) => void;
  isLoading: boolean;
  t: TFunction;
}) {
  // Disclosure choices survive changes to the filter and search text.
  const [collapsed, setCollapsed] = useState(() => new Set<LLMProvider>());
  const prefix = useId();
  const groups = useMemo(() => {
    const rows = new Map<LLMProvider, AgentRow[]>();
    const query = search.trim().toLowerCase();
    for (const project of projects) {
      const folderMatches = !query || [project.displayName, project.fullPath].some(value => value.toLowerCase().includes(query));
      for (const session of getAllSessions(project)) {
        const provider = session.__provider;
        if (filter !== 'all' && provider !== filter) continue;
        const { sessionName: title, sessionTime: time } = createSessionViewModel(session, currentTime, t);
        if (!folderMatches && !title.toLowerCase().includes(query)) continue;
        const group = rows.get(provider) ?? [];
        group.push({ project, session, title, time });
        rows.set(provider, group);
      }
    }
    for (const group of rows.values()) group.sort((a, b) => (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0));
    return rows;
  }, [projects, filter, search, currentTime, t]);

  return <div className="space-y-1 px-2 pb-2" aria-busy={isLoading}>
    {SIDEBAR_AGENTS.map(({ provider, label }) => {
      const rows = groups.get(provider);
      if (!rows?.length) return null;
      const expanded = !collapsed.has(provider);
      const Chevron = expanded ? ChevronDown : ChevronRight;
      const id = `${prefix}-${provider}`;
      return <section key={provider}>
        <button type="button" className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-muted" aria-expanded={expanded} aria-controls={id}
          onClick={() => setCollapsed(previous => {
            const next = new Set(previous);
            if (!next.delete(provider)) next.add(provider);
            return next;
          })}>
          <Chevron aria-hidden className="size-3.5 shrink-0" />
          <span aria-hidden><LLMProviderLogo provider={provider} className="size-4" /></span>
          <span className="min-w-0 flex-1 truncate text-xs font-medium">{label}</span>
          <span className="text-[11px] tabular-nums text-muted-foreground">{rows.length}</span>
        </button>
        <div id={id} hidden={!expanded}>
          {expanded && rows.map(({ project, session, title, time }) => (
            <a key={`${project.projectId}:${session.id}`} href={`/session/${encodeURIComponent(session.id)}`} aria-current={session.id === selectedId ? 'page' : undefined}
              className={cn('block rounded-md px-2 py-1.5 hover:bg-accent/60', session.id === selectedId && 'bg-primary/10')}
              onClick={event => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
                event.preventDefault();
                onProjectSelect(project);
                onSessionSelect(session, project.projectId);
              }}>
              <span title={title} className="block truncate text-[13px]">{title}</span>
              <span className="mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground">
                <span title={project.fullPath} className="inline-flex min-w-0 items-center gap-1 rounded bg-muted/70 px-1.5 py-0.5"><Folder aria-hidden className="size-3 shrink-0" /><span className="truncate">{project.displayName}</span></span>
                {time && <time dateTime={time} className="ml-auto shrink-0 tabular-nums">{formatCompactAge(time, currentTime)}</time>}
              </span>
            </a>
          ))}
        </div>
      </section>;
    })}
    {isLoading || groups.size === 0 ? <p role="status" className="px-2 py-4 text-center text-xs text-muted-foreground">{t(isLoading ? 'sessions.loadingSessions' : 'search.noMatchingSessions')}</p> : null}
  </div>;
}
