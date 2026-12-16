import { inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { from, switchMap, timer } from 'rxjs';
import { environment } from '../../../environments/environment';
import { MockDb } from './mock-db';
import { Ctx, MockError, Reply, routes } from './mock-routes';

/**
 * Answers every request to ".../api/*" from the in-browser MockDb when environment.useMock is true.
 * When false (or not registered) requests go to the real backend untouched.
 */
export const mockBackendInterceptor: HttpInterceptorFn = (req, next) => {
  const marker = req.url.indexOf('/api/');
  if (!environment.useMock || marker === -1) return next(req);

  const path = req.url.slice(marker + 5).split('?')[0].replace(/\/+$/, '');
  const db = inject(MockDb);

  return from(db.ready()).pipe(
    switchMap(() => timer(db.state.config.latencyMs)),
    switchMap(() => from(respond(req, path, db)))
  );
};

async function respond(
  req: HttpRequest<unknown>,
  path: string,
  db: MockDb
): Promise<HttpResponse<unknown>> {
  const fail = (status: number, message: string): never => {
    throw new HttpErrorResponse({
      status,
      statusText: message,
      url: req.url,
      error: { message, error: message }
    });
  };

  const forced = db.state.config.forcedErrors.find(
    f => f.method.toUpperCase() === req.method && path.includes(f.path)
  );
  if (forced) return fail(forced.status, forced.message);

  const match = routes
    .map(r => ({ r, m: r.method === req.method ? r.regex.exec(path) : null }))
    .find(x => x.m);

  if (!match) {
    console.warn(`[mock-api] No mock handler for ${req.method} /${path}`);
    return fail(404, `Mock endpoint not implemented: ${req.method} /${path}`);
  }

  const token = localStorage.getItem('token') ?? '';
  const id = /^mock-token-(\d+)$/.exec(token)?.[1];
  const user = id ? db.state.users.find(u => u.id === +id) ?? null : null;

  const { access } = match.r;
  if (access !== 'public') {
    if (!user) return fail(401, 'Authentication required');
    if (!user.is_active) return fail(403, 'Account is deactivated');
    if (Array.isArray(access) && !access.includes(user.role)) {
      return fail(403, 'You do not have permission to perform this action');
    }
  }

  const ctx: Ctx = {
    db: db.state,
    params: match.m!.slice(1),
    body: req.body,
    user,
    query: k => req.params.get(k)
  };

  try {
    const out = await match.r.handler(ctx);
    const reply = out instanceof Reply ? out : new Reply(200, out);
    if (req.method !== 'GET') db.persist();
    // Clone so components mutating a response can't corrupt the store.
    return new HttpResponse({ status: reply.status, url: req.url, body: structuredClone(reply.body) });
  } catch (e) {
    if (e instanceof MockError) return fail(e.status, e.message);
    throw e;
  }
}