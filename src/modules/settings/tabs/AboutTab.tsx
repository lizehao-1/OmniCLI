import { ExternalLink, MessageSquare, Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { CLOUDCLI_WORDMARK_FONT_FAMILY } from '@/shared/constants';
import { useVersionCheck } from '@/shared/hooks/useVersionCheck';

const GITHUB_REPO_URL = 'https://github.com/lizehao-1/OmniCLI';
const UPSTREAM_URL = 'https://github.com/siteboon/claudecodeui';

/** Used by Settings to show the OmniCLI version, repository and upstream attribution. */
export default function AboutTab() {
  const { t } = useTranslation('settings');
  const { updateAvailable, latestVersion, currentVersion, releaseInfo } = useVersionCheck('lizehao-1', 'OmniCLI');
  const releasesUrl = releaseInfo?.htmlUrl || `${GITHUB_REPO_URL}/releases`;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary/90 shadow-sm">
          <MessageSquare aria-hidden="true" className="h-5 w-5 text-primary-foreground" />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-foreground" style={{ fontFamily: CLOUDCLI_WORDMARK_FONT_FAMILY }}>
              OmniCLI
            </h3>
            <a href={releasesUrl} target="_blank" rel="noopener noreferrer"
              className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground">
              v{currentVersion}
            </a>
            {updateAvailable && latestVersion && (
              <a href={releasesUrl} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1 rounded-full bg-green-500/10 px-2 py-0.5 text-[10px] font-medium text-green-600 hover:bg-green-500/20 dark:text-green-400">
                {t('apiKeys.version.updateAvailable', { version: latestVersion })}
                <ExternalLink aria-hidden="true" className="h-2.5 w-2.5" />
              </a>
            )}
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">{t('about.tagline')}</p>
        </div>
      </div>
      <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer"
        className="inline-flex items-center gap-2 rounded-lg border border-border/60 bg-background px-3.5 py-2 text-sm font-medium hover:bg-muted/50">
        <Star aria-hidden="true" className="h-4 w-4" />
        {t('about.starOnGitHub')}
      </a>
      <section className="space-y-2 rounded-lg border border-border bg-muted/30 p-4 text-sm">
        <h3 className="font-medium text-foreground">{t('about.attributionTitle')}</h3>
        <p className="text-muted-foreground">{t('about.attribution')}</p>
        <a href={UPSTREAM_URL} target="_blank" rel="noopener noreferrer" className="break-words text-primary underline">
          CloudCLI UI ({UPSTREAM_URL})
        </a>
      </section>
    </div>
  );
}
