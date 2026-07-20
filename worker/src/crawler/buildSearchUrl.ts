import { ymdToPcc } from '../utils/date';

export function buildSearchUrl(baseUrl: string, startYmd: string, endYmd: string, pageIndex = 1): string {
  const url = new URL(baseUrl);
  // TENDER_BASE_URL may still contain parameters from an older deployment.
  // Rebuild the PCC query from scratch so stale pageIndex/pageSize values cannot
  // override the displaytag pagination parameter used by the current site.
  url.search = '';
  const params: Record<string, string> = {
    firstSearch: pageIndex === 1 ? 'true' : 'false',
    searchType: 'basic',
    isBinding: 'N',
    isLogIn: 'N',
    level_1: 'on',
    orgName: '',
    orgId: '',
    tenderName: '',
    tenderId: '',
    tenderType: 'TENDER_DECLARATION',
    tenderWay: 'TENDER_WAY_ALL_DECLARATION',
    dateType: 'isNow',
    tenderStartDate: ymdToPcc(startYmd),
    tenderEndDate: ymdToPcc(endYmd),
    radProctrgCate: '',
    policyAdvocacy: '',
    'd-49738-p': String(pageIndex)
  };
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  return url.toString();
}
