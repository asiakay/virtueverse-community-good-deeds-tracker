import { Hono } from "hono";
import type { Env } from './core-utils';
import { UserEntity, DeedEntity, DeedCatalogEntity } from "./entities";
import { ok, bad, notFound, isStr } from './core-utils';
import type { User, Deed } from "@shared/types";
export function userRoutes(app: Hono<{ Bindings: Env }>) {
  // Ensure seed data on first load
  app.use('*', async (c, next) => {
    await Promise.all([
      UserEntity.ensureSeed(c.env),
      DeedCatalogEntity.ensureSeed(c.env),
      DeedEntity.ensureSeed(c.env),
    ]);
    await next();
  });
  // AUTH
  app.post('/api/auth/login', async (c) => {
    const { email, password } = await c.req.json<{ email?: string; password?: string }>();
    if (!isStr(email) || !isStr(password)) return bad(c, 'Email and password required');
    const user = new UserEntity(c.env, email);
    if (!(await user.exists())) return notFound(c, 'Invalid credentials');
    const state = await user.getState();
    if (state.password !== password) return bad(c, 'Invalid credentials');
    const { password: _, ...userResponse } = state;
    return ok(c, userResponse);
  });
  app.post('/api/auth/signup', async (c) => {
    const { name, email, password } = await c.req.json<{ name?: string; email?: string; password?: string }>();
    if (!isStr(name) || !isStr(email) || !isStr(password)) return bad(c, 'Name, email, and password required');
    const user = new UserEntity(c.env, email);
    if (await user.exists()) return bad(c, 'User with this email already exists');
    const newUser: User = { id: crypto.randomUUID(), name, email, password, role: 'user', credits: 0 };
    await UserEntity.create(c.env, newUser);
    const { password: _, ...userResponse } = newUser;
    return ok(c, userResponse);
  });
  // PROFILE
  app.get('/api/profile/:email', async (c) => {
    const email = c.req.param('email');
    const user = new UserEntity(c.env, email);
    if (!(await user.exists())) return notFound(c, 'User not found');
    const state = await user.getState();
    const { password: _, ...userResponse } = state;
    return ok(c, userResponse);
  });
  // DEED CATALOG
  app.get('/api/deeds/catalog', async (c) => {
    const { items } = await DeedCatalogEntity.list(c.env);
    return ok(c, items);
  });
  // DEEDS
  app.get('/api/deeds/:userId', async (c) => {
    const userId = c.req.param('userId');
    const { items: allDeeds } = await DeedEntity.list(c.env);
    const userDeeds = allDeeds.filter(d => d.userId === userId).sort((a, b) => b.createdAt - a.createdAt);
    return ok(c, userDeeds);
  });
  app.post('/api/deeds', async (c) => {
    const { userId, deedType, description, proofUrl } = await c.req.json<Partial<Deed>>();
    if (!isStr(userId) || !isStr(deedType) || !isStr(description) || !isStr(proofUrl)) {
      return bad(c, 'Missing required fields');
    }
    const newDeed: Deed = {
      id: crypto.randomUUID(),
      userId,
      deedType,
      description,
      proofUrl,
      status: 'pending',
      creditsAwarded: 0,
      createdAt: Date.now(),
    };
    await DeedEntity.create(c.env, newDeed);
    return ok(c, newDeed);
  });
  // LEADERBOARD
  app.get('/api/leaderboard', async (c) => {
    const { items: users } = await UserEntity.list(c.env);
    const leaderboard = users
      .filter(u => u.role === 'user')
      .sort((a, b) => b.credits - a.credits)
      .slice(0, 10)
      .map(({ id, name, credits }) => ({ id, name, credits }));
    return ok(c, leaderboard);
  });
}