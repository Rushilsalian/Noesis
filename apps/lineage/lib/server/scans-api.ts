import { createDatasourceHandlers, createScanHandlers, createScansCronHandlers } from '@noesis/lineage-server';

/** Hosted scans, datasource CRUD and the scans cron (logic lives in packages/lineage-server). */
export const scansApi = createScanHandlers();
export const datasourcesApi = createDatasourceHandlers();
export const scansCron = createScansCronHandlers();
