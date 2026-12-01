import { Router, Request, Response } from 'express';
import { SeedDiagramSvgs, type SeedDiagramKey } from '../../scripts/seed-diagrams';

const router = Router();

router.get('/:diagramName', (req: Request, res: Response) => {
  const rawName = String(req.params.diagramName || '').replace(/\.svg$/i, '');
  if (!Object.prototype.hasOwnProperty.call(SeedDiagramSvgs, rawName)) {
    res.status(404).json({ success: false, message: 'Diagram not found' });
    return;
  }

  const svg = SeedDiagramSvgs[rawName as SeedDiagramKey];
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.status(200).send(svg);
});

export const diagramRoutes = router;
