export const JOB_BOARD_DOMAINS = [
  'linkedin.com',
  'indeed.com',
  'indeed.fr',
  'glassdoor.com',
  'glassdoor.fr',
  'monster.com',
  'monster.fr',
  'welcometothejungle.com',
  'francetravail.fr',
  'pole-emploi.fr',
  'apec.fr',
  'hellowork.com',
  'regionsjob.com',
  'meteojob.com',
  'jooble.org',
  'talent.com',
  'adzuna.fr',
  'jobijoba.com',
  'cadremploi.fr',
  'free-work.com',
  'freelance-info.fr',
  'jobteaser.com',
  'ziprecruiter.com',
  'simplyhired.com',
  'optioncarriere.com',
  'jobrapido.com',
  'keljob.com',
  'stackoverflow.com',
  'malt.fr',
  'lehibou.com',
  'choosemycompany.com',
  'chooseyourboss.com',
  'emploi-store.fr',
  'jobsora.com',
  'neuvoo.com',
];

export const BLOCKED_SOCIAL_DOMAINS = [
  'facebook.com',
  'twitter.com',
  'x.com',
  'reddit.com',
];

const BLOCKED_SEARCH_DOMAINS = [
  'google.com',
  'bing.com',
  'search.yahoo.com',
  'duckduckgo.com',
  'baidu.com',
];

export function isAllowedJobUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    if (!['http:', 'https:'].includes(url.protocol) || !host) return false;
    const blockedDomains = [...BLOCKED_SOCIAL_DOMAINS, ...BLOCKED_SEARCH_DOMAINS];
    return !blockedDomains.some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}
