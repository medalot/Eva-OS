import type { Request, Response, NextFunction } from 'express';

/**
 * Standard defensive HTTP response headers safe for AI Studio iframe previews.
 * Note: Intentionally omits X-Frame-Options so the preview iframe keeps working.
 */
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  next();
}

interface RateBucket {
  count: number;
  resetAt: number;
}

/**
 * Lightweight in-memory sliding-window rate limiter keyed by client IP + bucket name.
 * No external dependencies required.
 */
export function createRateLimiter(opts: {
  name: string;
  windowMs: number;
  maxRequests: number;
}) {
  const buckets = new Map<string, RateBucket>();

  // Periodically prune expired buckets so memory stays bounded.
  const pruneInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets.entries()) {
      if (entry.resetAt <= now) buckets.delete(key);
    }
  }, Math.max(opts.windowMs, 60_000));
  if (typeof pruneInterval.unref === 'function') pruneInterval.unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = (req.ip || req.socket.remoteAddress || 'unknown').replace(/^::ffff:/, '');
    const key = `${opts.name}:${ip}`;
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
      next();
      return;
    }

    existing.count += 1;
    if (existing.count > opts.maxRequests) {
      const retrySec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      res.status(429).json({
        error: `Too many requests. Please wait ${retrySec}s and try again.`,
      });
      return;
    }

    next();
  };
}
