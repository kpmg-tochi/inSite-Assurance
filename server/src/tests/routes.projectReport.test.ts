/**
 * Project report (2026-11-29): GET /projects/:id/report.pdf?sections=… builds one PDF about a live
 * project. Overview always; Progress, Money and Monitoring on request, each refused without its
 * permission; drafts refused; project visibility as for every project route; document titles link
 * to the document in the portal.
 *
 * Seeded fixtures (programme tenant): PRG-103 (Direct Intervention, CoC issued, handover accepted,
 * payments, document register), PRG-105 (live, visits, one interim payment), PRG-211 (accepted visits,
 * findings), PRG-221; lagos.me@ (SUBEB M&E: assigned to PRG-221, -241, -242; visits:view and
 * findings:manage, no payments:view).
 */
import { resetTestDatabase } from './helpers/testDb';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Express } from 'express';
import request from 'supertest';
import crypto from 'node:crypto';
import { pdfText } from '../integrations/project-report-pdf.service';

type PrismaClientType = typeof import('../config/prisma')['prisma'];

let app: Express;
let prisma: PrismaClientType;

const PASSWORD = 'Password123!';
const ADMIN = 'admin@ubec.test';
const LAGOS_ME = 'lagos.me@ubec.test';
const ids: Record<string, string> = {};

const tokens: Record<string, string> = {};
async function web(email: string) {
  if (!tokens[email]) {
    const res = await request(app).post('/api/v1/auth/login').send({ email, password: PASSWORD });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    tokens[email] = res.body.data.accessToken as string;
  }
  return { Authorization: `Bearer ${tokens[email]}` };
}

interface Download {
  status: number;
  pdf: Buffer | null;
  disposition: string;
  body: { error?: { code?: string } } | null;
}

async function report(projectId: string, sections: string | null, email = ADMIN): Promise<Download> {
  const res = await request(app)
    .get(`/api/v1/projects/${projectId}/report.pdf`)
    .query(sections === null ? {} : { sections })
    .set(await web(email))
    .buffer(true)
    .parse((r, cb) => {
      const chunks: Buffer[] = [];
      r.on('data', (c: Buffer) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    });
  if (res.status !== 200) return { status: res.status, pdf: null, disposition: '', body: JSON.parse(String(res.body)) };
  assert.match(String(res.headers['content-type']), /application\/pdf/);
  return { status: 200, pdf: res.body as Buffer, disposition: String(res.headers['content-disposition']), body: null };
}

/** Page objects are written uncompressed by pdfkit. */
const pageCount = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;

before(async () => {
  await resetTestDatabase();
  ({ prisma } = await import('../config/prisma'));
  const { createApp } = await import('../app');
  app = createApp();
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'programme-authority' } });
  ids.tenant = tenant.id;
  for (const code of ['PRG-103', 'PRG-105', 'PRG-211', 'PRG-221']) {
    ids[code] = (await prisma.project.findFirstOrThrow({ where: { tenantId: tenant.id, codePrefix: code } })).id;
  }
});

after(async () => {
  await prisma?.$disconnect();
});

describe('Project report PDF', () => {
  it('builds every section for a project late in its cycle, with portal links to its documents', async () => {
    const all = await report(ids['PRG-103'], 'PROGRESS,MONEY,MONITORING');
    assert.equal(all.status, 200, JSON.stringify(all.body));
    assert.equal(all.pdf!.subarray(0, 5).toString('latin1'), '%PDF-');
    assert.match(all.disposition, /project report/i);
    assert.match(all.disposition, /\.pdf/);
    const doc = await prisma.projectDocument.findFirstOrThrow({ where: { projectId: ids['PRG-103'], isArchived: false, documentType: { code: 'CONTRACT' } } });
    assert.ok(all.pdf!.toString('latin1').includes(`/app/projects/${ids['PRG-103']}/documents?documentId=${doc.id}`), 'a document title links to the portal');

    const overviewOnly = await report(ids['PRG-103'], null);
    assert.equal(overviewOnly.status, 200);
    assert.ok(pageCount(all.pdf!) > pageCount(overviewOnly.pdf!), 'the sections add pages');
    // Each section after the overview starts on a new page.
    assert.ok(pageCount(all.pdf!) >= 4);
  });

  it('builds for projects with monitoring visits, findings and payments', async () => {
    for (const code of ['PRG-105', 'PRG-211']) {
      const r = await report(ids[code], 'progress, money ,monitoring,MONEY');
      assert.equal(r.status, 200, `${code}: ${JSON.stringify(r.body)}`);
    }
  });

  it('refuses a section the reader may not see, and allows the ones they may', async () => {
    const money = await report(ids['PRG-221'], 'MONEY', LAGOS_ME);
    assert.equal(money.status, 403);
    assert.equal(money.body?.error?.code, 'REPORT_SECTION_FORBIDDEN');
    const monitoring = await report(ids['PRG-221'], 'PROGRESS,MONITORING', LAGOS_ME);
    assert.equal(monitoring.status, 200, JSON.stringify(monitoring.body));
  });

  it('follows project visibility', async () => {
    const r = await report(ids['PRG-105'], null, LAGOS_ME);
    assert.ok(r.status === 403 || r.status === 404, `expected a refusal, got ${r.status}`);
  });

  it('refuses an unknown section and a draft', async () => {
    const bad = await report(ids['PRG-103'], 'PROGRESS,BUDGET');
    assert.equal(bad.status, 400);
    const draft = await prisma.project.create({ data: { tenantId: ids.tenant, name: 'Report draft', codePrefix: 'RPT-001' } });
    const r = await report(draft.id, null);
    assert.equal(r.status, 409);
    assert.equal(r.body?.error?.code, 'PROJECT_IS_DRAFT');
  });
});

describe('pdfText', () => {
  it('keeps what the standard fonts draw and folds the rest', () => {
    assert.equal(pdfText('₦144,000'), 'NGN 144,000');
    assert.equal(pdfText('Ọ̀yọ́ – Ìbàdàn'), 'Oyo – Ibadan');
    assert.equal(pdfText('≤ 3 → done ✓'), '<= 3 -> done Yes');
    assert.equal(pdfText('日本'), '??');
    assert.equal(pdfText(null), '');
  });
});

async function portfolio(body: unknown, email = ADMIN): Promise<Download> {
  const res = await request(app)
    .post('/api/v1/reports/portfolio.pdf')
    .send(body as object)
    .set(await web(email))
    .buffer(true)
    .parse((r, cb) => {
      const chunks: Buffer[] = [];
      r.on('data', (c: Buffer) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    });
  if (res.status !== 200) return { status: res.status, pdf: null, disposition: '', body: JSON.parse(String(res.body)) };
  assert.match(String(res.headers['content-type']), /application\/pdf/);
  return { status: 200, pdf: res.body as Buffer, disposition: String(res.headers['content-disposition']), body: null };
}

describe('Portfolio report PDF', () => {
  it('builds a summary and one page per chosen project, archived ones included, each linking to its project', async () => {
    const rows = await prisma.project.findMany({ where: { tenantId: ids.tenant, status: { in: ['ACTIVE', 'ARCHIVED'] } }, select: { id: true, status: true } });
    assert.ok(rows.some((r) => r.status === 'ARCHIVED'), 'the seed has an archived project');
    const all = await portfolio({ projectIds: rows.map((r) => r.id), selectionLabel: 'Every project · test' });
    assert.equal(all.status, 200, JSON.stringify(all.body));
    assert.equal(all.pdf!.subarray(0, 5).toString('latin1'), '%PDF-');
    assert.match(all.disposition, /portfolio report/i);
    const text = all.pdf!.toString('latin1');
    for (const r of rows) assert.ok(text.includes(`/app/projects/${r.id}/dashboard`), `links to project ${r.id}`);
    assert.ok(pageCount(all.pdf!) > rows.length, 'one page per project after the summary');

    const summaryOnly = await portfolio({ projectIds: rows.map((r) => r.id), projectPages: false });
    assert.equal(summaryOnly.status, 200);
    assert.ok(pageCount(summaryOnly.pdf!) < pageCount(all.pdf!));
  });

  it('builds for a reader without payments or scope permissions', async () => {
    const r = await portfolio({ projectIds: [ids['PRG-221']] }, LAGOS_ME);
    assert.equal(r.status, 200, JSON.stringify(r.body));
  });

  it('refuses a project the reader cannot see, and a selection outside the limits', async () => {
    const hidden = await portfolio({ projectIds: [ids['PRG-221'], ids['PRG-105']] }, LAGOS_ME);
    assert.equal(hidden.status, 404);
    assert.equal(hidden.body?.error?.code, 'REPORT_PROJECTS_NOT_FOUND');
    assert.equal((await portfolio({ projectIds: [] })).status, 400);
    assert.equal((await portfolio({ projectIds: Array.from({ length: 201 }, () => crypto.randomUUID()) })).status, 400);
    assert.equal((await portfolio({ projectIds: ['not-a-uuid'] })).status, 400);
  });
});
