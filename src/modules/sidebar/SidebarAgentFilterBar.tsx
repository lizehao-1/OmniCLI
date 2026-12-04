import type { TFunction } from 'i18next';

import { SIDEBAR_AGENTS } from '@/shared/constants';
import type { SidebarAgentFilter } from '@/shared/types';
import { cn } from '@/shared/utils';

/** Used by SidebarContent to restrict the current list to one provider. */
export function SidebarAgentFilterBar({ value, onChange, t }: {
  value: SidebarAgentFilter;
  onChange: (filter: SidebarAgentFilter) => void;
  t: TFunction;
}) {
  const options = [{ provider: 'all' as const, short: t('projects.all'), label: t('projects.all') }, ...SIDEBAR_AGENTS];
  return (
    <div role="group" aria-label={t('search.agentFilter')} className="flex shrink-0 gap-1 overflow-x-auto px-3 py-1.5">
      {options.map(({ provider, short, label }) => (
        <button key={provider} type="button" title={label} aria-pressed={value === provider}
          className={cn('shrink-0 rounded-full border px-2 py-1 text-[11px] font-medium', value === provider
            ? 'border-primary/30 bg-primary/10 text-foreground' : 'border-transparent text-muted-foreground hover:bg-muted')}
          onClick={() => onChange(provider)}>{short}</button>
      ))}
    </div>
  );
}
