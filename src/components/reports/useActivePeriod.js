import {useFinance} from '../finance/shared';
export function useActivePeriod(){return useFinance('/reports/active-period').data?.period||null;}
