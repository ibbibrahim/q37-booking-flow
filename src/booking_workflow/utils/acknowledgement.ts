import type { UserRole, WorkflowRequest, WorkflowStatus } from '../types/workflow';

const NOC_STATUS: WorkflowStatus = 'With NOC';
const INGEST_STATUS: WorkflowStatus = 'With Ingest';

/** True when the viewing team's request is waiting on that team's acknowledgement. */
export function isAwaitingAcknowledgement(request: WorkflowRequest, userRole: UserRole): boolean {
  if (userRole === 'NOC') {
    return request.status === NOC_STATUS && request.nocAcknowledged !== true;
  }
  if (userRole === 'Ingest') {
    return request.status === INGEST_STATUS && request.ingestAcknowledged !== true;
  }
  return false;
}

/** Team name used in the "not yet acknowledged" tooltip. */
export function acknowledgementTeamLabel(userRole: UserRole): string {
  return userRole === 'Ingest' ? 'Ingest' : 'NOC';
}
