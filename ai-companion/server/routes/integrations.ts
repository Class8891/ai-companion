import { Hono } from "hono";
import type { Context } from "hono";
import db from "../db";

const router = new Hono();

// 获取所有集成配置
router.get("/", (c: Context) => {
  try {
    const integrations = db.query(`
      SELECT i.*, a.name as agent_name, a.avatar as agent_avatar
      FROM integrations i LEFT JOIN agents a ON i.agent_id = a.id
      ORDER BY i.created_at DESC
    `).all();
    return c.json({ success: true, data: integrations });
  } catch (e: any) {
    console.error(`[integrations] 查询失败: ${e.message}`);
    return c.json({ success: false, error: `查询集成列表失败: ${e.message}` }, 500);
  }
});

// 获取单个集成
router.get("/:id", (c: Context) => {
  try {
    const id = c.req.param("id");
    const integration = db.query(`
      SELECT i.*, a.name as agent_name, a.avatar as agent_avatar
      FROM integrations i LEFT JOIN agents a ON i.agent_id = a.id
      WHERE i.id = ?
    `).get(id);
    if (!integration) return c.json({ success: false, error: "集成不存在" }, 404);
    return c.json({ success: true, data: integration });
  } catch (e: any) {
    console.error(`[integrations] 查询单个失败: ${e.message}`);
    return c.json({ success: false, error: `查询集成失败: ${e.message}` }, 500);
  }
});

// 创建/更新集成
router.post("/", async (c: Context) => {
  let body: any;
  try { body = await c.req.json(); } catch {
    return c.json({ success: false, error: "请求体格式错误，请发送有效的 JSON" }, 400);
  }
  const id = body.id || crypto.randomUUID();

  if (body.agent_id) {
    const agent = db.query("SELECT * FROM agents WHERE id = ?").get(body.agent_id);
    if (!agent) return c.json({ success: false, error: "Agent 不存在" }, 400);
  }

  db.query(`
    INSERT OR REPLACE INTO integrations (id, platform, name, config, agent_id, is_enabled, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(
    id,
    body.platform || "web",
    body.name || "",
    JSON.stringify(body.config || {}),
    body.agent_id || null,
    body.is_enabled ?? 0
  );

  const integration = db.query(`
    SELECT i.*, a.name as agent_name FROM integrations i LEFT JOIN agents a ON i.agent_id = a.id WHERE i.id = ?
  `).get(id);
  return c.json({ success: true, data: integration }, 201);
});

// 更新集成
router.put("/:id", async (c: Context) => {
  const id = c.req.param("id");
  let body: any;
  try { body = await c.req.json(); } catch {
    return c.json({ success: false, error: "请求体格式错误，请发送有效的 JSON" }, 400);
  }
  const existing = db.query("SELECT * FROM integrations WHERE id = ?").get(id) as any;
  if (!existing) return c.json({ success: false, error: "集成不存在" }, 404);

  db.query(`
    UPDATE integrations SET
      name=?, config=?, agent_id=?, is_enabled=?, updated_at=datetime('now')
    WHERE id=?
  `).run(
    body.name ?? existing.name,
    body.config ? JSON.stringify(body.config) : existing.config,
    body.agent_id ?? existing.agent_id,
    body.is_enabled ?? existing.is_enabled,
    id
  );

  const integration = db.query(`
    SELECT i.*, a.name as agent_name FROM integrations i LEFT JOIN agents a ON i.agent_id = a.id WHERE i.id = ?
  `).get(id);
  return c.json({ success: true, data: integration });
});

// 删除集成
router.delete("/:id", (c: Context) => {
  const id = c.req.param("id");
  db.query("DELETE FROM integrations WHERE id = ?").run(id);
  return c.json({ success: true, message: "已删除" });
});

// 切换启用状态
router.post("/:id/toggle", (c: Context) => {
  const id = c.req.param("id");
  const existing = db.query("SELECT * FROM integrations WHERE id = ?").get(id) as any;
  if (!existing) return c.json({ success: false, error: "集成不存在" }, 404);

  const newState = existing.is_enabled ? 0 : 1;
  db.query("UPDATE integrations SET is_enabled = ?, updated_at = datetime('now') WHERE id = ?").run(newState, id);
  return c.json({ success: true, data: { is_enabled: newState } });
});

export default router;
