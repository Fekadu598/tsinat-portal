import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { Server } from 'node:http';

// Configure an isolated environment BEFORE any server module is imported.
// server/config.ts and server/env.ts capture env values at module load time.
// Synthetic, randomly generated test fixtures — never real deployment secrets.
export const TEST_PASSCODES = {
  CHAIRPERSON_PASSCODE: `SYNTHETIC_CHAIR_${crypto.randomBytes(8).toString('hex')}`,
  VICE_CHAIRPERSON_PASSCODE: `SYNTHETIC_VICE_${crypto.randomBytes(8).toString('hex')}`,
  POLITICS_SECTOR_PASSCODE: `SYNTHETIC_POL_${crypto.randomBytes(8).toString('hex')}`,
  ORGANIZATION_SECTOR_PASSCODE: `SYNTHETIC_ORG_${crypto.randomBytes(8).toString('hex')}`,
  FINANCE_SECTOR_PASSCODE: `SYNTHETIC_FIN_${crypto.randomBytes(8).toString('hex')}`,
  FAMILY_HIDASSE_PASSCODE: `SYNTHETIC_HID_${crypto.randomBytes(8).toString('hex')}`,
  FAMILY_BIRHAN_PASSCODE: `SYNTHETIC_BIR_${crypto.randomBytes(8).toString('hex')}`,
  FAMILY_ABIRHOT_PASSCODE: `SYNTHETIC_ABR_${crypto.randomBytes(8).toString('hex')}`,
  FAMILY_BEKUR_LIJ_PASSCODE: `SYNTHETIC_BEK_${crypto.randomBytes(8).toString('hex')}`,
  DOCS_VAULT_PASSCODE: `SYNTHETIC_VAULT_${crypto.randomBytes(8).toString('hex')}`,
} as const;

export const TEST_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export const TMP_ROOT = fs.mkdtempSync(
  path.join(os.tmpdir(), 'tsinat-security-tests-')
);

process.env.TSINAT_SKIP_ENV_FILE = '1';
process.env.NODE_ENV = 'test';
process.env.DATA_DIR = path.join(TMP_ROOT, 'data');
process.env.UPLOADS_DIR = path.join(TMP_ROOT, 'data', 'uploads');
process.env.SESSION_SECRET = TEST_SESSION_SECRET;
process.env.ALLOWED_ORIGINS = 'https://allowed.example';
delete process.env.VERCEL;
// Set to empty string (defined, falsy) rather than delete so no env loader can
// re-populate production Postgres credentials from .env during tests.
process.env.POSTGRES_URL = '';
process.env.POSTGRES_URL_NON_POOLING = '';
process.env.DATABASE_URL = '';
Object.assign(process.env, TEST_PASSCODES);

export interface TestResponse {
  status: number;
  headers: Headers;
  json: any;
  text: string;
  buffer: Buffer;
}

export interface RequestOptions {
  method?: string;
  token?: string;
  body?: unknown;
  rawBody?: Buffer | Uint8Array | string;
  headers?: Record<string, string>;
}

export interface TestServer {
  baseUrl: string;
  server: Server;
  close: () => Promise<void>;
  request: (urlPath: string, options?: RequestOptions) => Promise<TestResponse>;
  login: (
    targetType: string,
    targetKey: string,
    passcode?: string
  ) => Promise<{ status: number; token?: string; account?: any; json: any }>;
}

export async function startTestServer(): Promise<TestServer> {
  const { app } = await import('../server.ts');
  const server = await new Promise<Server>((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Could not determine test server port');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const request = async (
    urlPath: string,
    options: RequestOptions = {}
  ): Promise<TestResponse> => {
    const headers: Record<string, string> = { ...(options.headers || {}) };
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    let body: BodyInit | undefined;
    if (options.rawBody !== undefined) {
      body = options.rawBody as BodyInit;
    } else if (options.body !== undefined) {
      headers['Content-Type'] = headers['Content-Type'] || 'application/json';
      body = JSON.stringify(options.body);
    }
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method: options.method || 'GET',
      headers,
      body,
      redirect: 'manual',
    });
    const buffer = Buffer.from(await res.arrayBuffer());
    const text = buffer.toString('utf8');
    let json: any = undefined;
    try {
      json = JSON.parse(text);
    } catch {
      json = undefined;
    }
    return { status: res.status, headers: res.headers, json, text, buffer };
  };

  const login = async (
    targetType: string,
    targetKey: string,
    passcode?: string
  ) => {
    const key = `${targetType}:${targetKey}`;
    const envKey: Record<string, keyof typeof TEST_PASSCODES> = {
      'oversight:chairperson': 'CHAIRPERSON_PASSCODE',
      'oversight:vice_chairperson': 'VICE_CHAIRPERSON_PASSCODE',
      'sector:politics': 'POLITICS_SECTOR_PASSCODE',
      'sector:organization': 'ORGANIZATION_SECTOR_PASSCODE',
      'sector:finance': 'FINANCE_SECTOR_PASSCODE',
      'family:hidasse': 'FAMILY_HIDASSE_PASSCODE',
      'family:birhan': 'FAMILY_BIRHAN_PASSCODE',
      'family:abirhot': 'FAMILY_ABIRHOT_PASSCODE',
      'family:bekur_lij': 'FAMILY_BEKUR_LIJ_PASSCODE',
    };
    const pw = passcode ?? TEST_PASSCODES[envKey[key]];
    const res = await request('/api/auth/login', {
      method: 'POST',
      body: {
        targetType,
        targetKey,
        accountId:
          targetType === 'oversight'
            ? targetKey === 'chairperson'
              ? 'acc-chair'
              : 'acc-vchair'
            : targetType === 'sector'
              ? `acc-coord-${targetKey === 'organization' ? 'org' : targetKey === 'finance' ? 'fin' : 'pol'}`
              : {
                  hidasse: 'acc-fam-1',
                  birhan: 'acc-fam-2',
                  abirhot: 'acc-fam-3',
                  bekur_lij: 'acc-fam-4',
                }[targetKey],
        expectedRole:
          targetType === 'oversight'
            ? 'LEADERSHIP'
            : targetType === 'sector'
              ? 'COORDINATOR'
              : 'FAMILY_CHAIR',
        password: pw,
      },
    });
    return {
      status: res.status,
      token: res.json?.token,
      account: res.json?.account,
      json: res.json,
    };
  };

  const close = async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    fs.rmSync(TMP_ROOT, { recursive: true, force: true });
  };

  return { baseUrl, server, close, request, login };
}

export const PDF_BUFFER = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF\n',
  'utf8'
);

export const PNG_BUFFER = Buffer.from(
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d],
);
