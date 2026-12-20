import { Response } from 'express';
import { getDB, isDBConnected } from '../../config/db.js';

export async function getHealth(_req: unknown, res: Response): Promise<void> {
  if (!isDBConnected()) {
    res.status(503).json({
      success: false,
      data: { status: 'error', mongodb: 'disconnected' },
      message: 'MongoDB is not connected',
    });
    return;
  }

  try {
    await getDB().command({ ping: 1 });
    res.status(200).json({
      success: true,
      data: { status: 'ok', mongodb: 'connected', checkedAt: new Date().toISOString() },
    });
  } catch (error) {
    res.status(503).json({
      success: false,
      data: { status: 'error', mongodb: 'unreachable' },
      message: error instanceof Error ? error.message : 'MongoDB health check failed',
    });
  }
}
