import { NextFunction, Request, Response } from 'express';
import { recordSuspiciousEvent } from '../db.js';

interface Bucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  label: string;
}) {
  const hits = new Map<string, Bucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip =
      String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
        .split(',')[0]
        .trim();
    const key = `${options.label}:${ip}`;
    const now = Date.now();

    let bucket = hits.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      hits.set(key, bucket);
    }

    bucket.count += 1;
    if (bucket.count > options.max) {
      if (bucket.count === options.max + 1) {
        recordSuspiciousEvent({
          eventType: 'rate_limit_exceeded',
          severity: 'medium',
          details: `Rate limit triggered on ${options.label} from ${ip} (${req.method} ${req.originalUrl})`,
        });
      }
      res.status(429).json({
        error: `Too many requests (${options.label}). Please wait a moment and try again.`,
      });
      return;
    }

    if (hits.size > 2000) {
      for (const [k, v] of hits.entries()) {
        if (v.resetAt <= now) hits.delete(k);
      }
    }

    next();
  };
}

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
}
