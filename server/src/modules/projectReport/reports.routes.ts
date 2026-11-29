import { NextFunction, Request, Response, Router } from 'express';
import { PortfolioReportRequestSchema } from '@insite/shared';
import { requireWebAuth } from '../../middleware/auth.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { buildPortfolioReport } from './portfolioReport.service';

/**
 * Portfolio report (2026-11-29). Mounted at /api/v1/reports. POST because a selection of up to 200
 * project ids does not fit a URL. Any web user; every project must be visible to them (the
 * portfolio's own visibility), sections follow their permissions.
 */
const router = Router();

router.post('/portfolio.pdf', requireWebAuth, validateBody(PortfolioReportRequestSchema), (req: Request, res: Response, next: NextFunction) => {
  Promise.resolve()
    .then(() => buildPortfolioReport(req.webUser!, req.body))
    .then(({ buffer, fileName }) => {
      res.attachment(fileName);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    }, next);
});

export { router as reportsRoutes };
