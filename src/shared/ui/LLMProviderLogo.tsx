import type { LLMProvider } from '@/shared/types';
import ClaudeLogo from '@/shared/ui/ClaudeLogo';
import CodexLogo from '@/shared/ui/CodexLogo';
import CursorLogo from '@/shared/ui/CursorLogo';
import OpenCodeLogo from '@/shared/ui/OpenCodeLogo';

type LLMProviderLogoProps = {
  provider?: LLMProvider | string | null;
  className?: string;
};

/** Used by the chat, onboarding, project-workspace, settings and sidebar modules to show which coding agent a session or project belongs to. */
export function LLMProviderLogo({
  provider = 'claude',
  className = 'w-5 h-5',
}: LLMProviderLogoProps) {
  if (provider === 'agy') {
    return (
      <svg viewBox="0 0 24 24" className={className} role="img" aria-label="Antigravity">
        <rect width="24" height="24" rx="6" fill="#7c3aed" />
        <path d="m5.5 16 6.5-11 6.5 11-6.5-4z" fill="white" />
        <path d="m9 18 3-2 3 2" fill="none" stroke="#ddd6fe" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (provider === 'cursor') {
    return <CursorLogo className={className} />;
  }

  if (provider === 'codex') {
    return <CodexLogo className={className} />;
  }

  if (provider === 'opencode') {
    return <OpenCodeLogo className={className} />;
  }

  return <ClaudeLogo className={className} />;
}
