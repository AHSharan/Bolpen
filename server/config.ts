import path from 'node:path';

// All settings are optional. The app must start with no .env file.
function bool(v: string | undefined, fallback: boolean): boolean {
  if (v === undefined || v === '') return fallback;
  return !['false', '0', 'no', 'off'].includes(v.toLowerCase());
}

const inDocker = process.env.DATA_DIR === '/data';

export const config = {
  port: Number(process.env.PORT || 3000),
  dataDir: path.resolve(process.env.DATA_DIR || (inDocker ? '/data' : './data')),
  demoMode: bool(process.env.DEMO_MODE, true),
  centreName: process.env.CENTRE_NAME || 'Demo Exam Centre',
  centreCode: (process.env.CENTRE_CODE || (bool(process.env.DEMO_MODE, true) ? '000001' : '')).trim().slice(0, 12),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 50),
  appVersion: '0.1.0',
};

export type Config = Omit<typeof config, 'centreCode'> & { centreCode?: string };
