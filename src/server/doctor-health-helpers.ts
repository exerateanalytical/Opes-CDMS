import type express from 'express';
export {createClinicalOrder} from './clinical-ops-service.ts';

export function extractRequestedTenantIdSafe(req: express.Request): number | null {
  const fromQuery = typeof req.query['tenantId'] === 'string' ? Number(req.query['tenantId']) : NaN;
  if (Number.isInteger(fromQuery) && fromQuery > 0) return fromQuery;
  const fromHeader = Number(req.headers['x-opes-tenant-id']);
  if (Number.isInteger(fromHeader) && fromHeader > 0) return fromHeader;
  return null;
}
