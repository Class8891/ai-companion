import { Hono } from "hono";
import type { Context } from "hono";
import db from "../db";

const router = new Hono();

// 获取所有设置
router.get("/", (c: Context) => {
  try {
    const settings = db.query("SELECT * FROM settings ORDER BY key").all();
    const map: Record<string, string> = {};
    for (const s of settings as any[]) {
      // 安全：不返回密码明文
      if (s.key === "admin_password") {
        map[s.key] = "******";
      } else {
        map[s.key] = s.value;
      }
    }
    return c.json({ success: true, data: map });
  } catch (e: any) {
    console.error(`[config] 查询设置失败: ${e.message}`);
    return c.json({ success: false, error: `查询设置失败: ${e.message}` }, 500);
  }
});

// 更新设置
router.put("/", async (c: Context) => {
  let body: any;
  try { body = await c.req.json(); } catch {
    return c.json({ success: false, error: "请求体格式错误，请发送有效的 JSON" }, 400);
  }
  const updates: Record<string, string> = body;

  for (const [key, value] of Object.entries(updates)) {
    if (typeof value !== "string") continue;
    db.query(
      "INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))"
    ).run(key, value);
  }

  return c.json({ success: true, message: "设置已更新" });
});

// 系统状态
router.get("/status", (c: Context) => {
  try {
    const totalModels = (db.query("SELECT COUNT(*) as cnt FROM models WHERE is_active = 1").get() as any)?.cnt || 0;
    const totalAgents = (db.query("SELECT COUNT(*) as cnt FROM agents WHERE is_active = 1").get() as any)?.cnt || 0;
    const totalConvs = (db.query("SELECT COUNT(*) as cnt FROM conversations").get() as any)?.cnt || 0;
    const enabledIntegrations = (db.query("SELECT COUNT(*) as cnt FROM integrations WHERE is_enabled = 1").get() as any)?.cnt || 0;
    const todayMsgs = (db.query(
      "SELECT COUNT(*) as cnt FROM messages WHERE date(created_at) = date('now') AND role = 'assistant'"
    ).get() as any)?.cnt || 0;

    return c.json({
      success: true,
      data: {
        models: totalModels,
        agents: totalAgents,
        conversations: totalConvs,
        integrations: enabledIntegrations,
        today_interactions: todayMsgs,
        server_uptime: process.uptime(),
        db_path: db.filename,
      },
    });
  } catch (e: any) {
    console.error(`[config] 状态查询失败: ${e.message}`);
    return c.json({ success: false, error: `状态查询失败: ${e.message}` }, 500);
  }
});

export default router;
