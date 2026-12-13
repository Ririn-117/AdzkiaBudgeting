import {useFinance,Feedback} from '../finance/shared';
import {project} from './originalReportData';
export function useOriginalReport(period){const f=useFinance('/reports');return {...f,report:project(f.data||{},period)};}
export function ReportFeedback({state}){return <Feedback {...state}/>;}
