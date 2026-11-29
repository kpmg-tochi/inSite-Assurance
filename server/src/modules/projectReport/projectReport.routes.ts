import { NextFunction, Request, Response, Router } from 'express';
import { ProjectReportQuerySchema } from '@insite/shared';
import { guardProjectRoutes } from '../../utils/accessControl';
import { requireWebAuth } from '../../middleware/auth.middleware';
import { buildProjectReport } from './projectReport.service';

/**
 * Project report (2026-11-29). Mounted at /api/v1/projects. Any web user who can see the project
 * may download it; each section beyond the overview needs that section's permission (403
 * REPORT_SECTION_FORBIDDEN), and parts inside a section follow the reader's permissions.
 */
const router = guardProjectRoutes(Router());

router.get('/:projectId/report.pdf', requireWebAuth, (req: Request, res: Response, next: NextFunction) => {
  Promise.resolve()
    .then(() => buildProjectReport(String(req.params.projectId), req.webUser!, ProjectReportQuerySchema.parse(req.query)))
    .then(({ buffer, fileName }) => {
      res.attachment(fileName);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    }, next);
});

export { router as projectReportRoutes };
