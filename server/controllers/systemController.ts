import type { Request, Response } from 'express';
import { getDashboardSummary } from '../services/dashboardService.ts';
import { getSettings, updateSettings } from '../services/settingsService.ts';

export function getDashboard(_req: Request, res: Response): void {
  const summary = getDashboardSummary();
  res.json(summary);
}

export function fetchSettings(_req: Request, res: Response): void {
  const settings = getSettings();
  res.json(settings);
}

export function saveSettings(req: Request, res: Response): void {
  const settings = updateSettings(req.body ?? {});
  res.json(settings);
}
