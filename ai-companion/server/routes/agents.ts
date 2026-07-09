import { Hono } from "hono";
import type { Context } from "hono";
import db from "../db";

const router = new Hono();

// 获取所有 Agent
router.get("/", (c: Context) => {
  try {
    const agents = db.query(`
      SELECT a.*, m.name as model_display_name
      FROM agents a LEFT JOIN models m ON a.model_id = m.id
      ORDER BY a.created_at DESC
    `).all();
    return c.json({ success: true, data: agents });
  } catch (e: any) {
    console.error(`[agents] 查询失败: ${e.message}`);
    return c.json({ success: false, error: `查询 Agent 列表失败: ${e.message}` }, 500);
  }
});

// 获取单个 Agent
router.get("/:id", (c: Context) => {
  try {
    const id = c.req.param("id");
    const agent = db.query(`
      SELECT a.*, m.name as model_display_name
      FROM agents a LEFT JOIN models m ON a.model_id = m.id
      WHERE a.id = ?
    `).get(id);
    if (!agent) return c.json({ success: false, error: "Agent 不存在" }, 404);
    return c.json({ success: true, data: agent });
  } catch (e: any) {
    console.error(`[agents] 查询单个失败: ${e.message}`);
    return c.json({ success: false, error: `查询 Agent 失败: ${e.message}` }, 500);
  }
});

// 创建 Agent
router.post("/", async (c: Context) => {
  let body: any;
  try { body = await c.req.json(); } catch {
    return c.json({ success: false, error: "请求体格式错误，请发送有效的 JSON" }, 400);
  }
  const id = body.id || crypto.randomUUID();

  if (!body.model_id) return c.json({ success: false, error: "必须选择模型" }, 400);

  const model = db.query("SELECT * FROM models WHERE id = ?").get(body.model_id);
  if (!model) return c.json({ success: false, error: "所选模型不存在" }, 400);

  try {
    db.query(`
      INSERT INTO agents (id, name, description, personality, system_prompt, model_id, avatar, color, knowledge_base, temperature_override, max_tokens_override)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      body.name || "未命名 Agent",
      body.description || "",
      body.personality || "你是一个友好的AI助手。",
      body.system_prompt || "",
      body.model_id,
      body.avatar || "🤖",
      body.color || "#6366f1",
      body.knowledge_base || "",
      body.temperature_override || 0,
      body.max_tokens_override || 0
    );
    const agent = db.query("SELECT * FROM agents WHERE id = ?").get(id);
    return c.json({ success: true, data: agent }, 201);
  } catch (e: any) {
    return c.json({ success: false, error: e.message }, 400);
  }
});

// 更新 Agent
router.put("/:id", async (c: Context) => {
  const id = c.req.param("id");
  let body: any;
  try { body = await c.req.json(); } catch {
    return c.json({ success: false, error: "请求体格式错误，请发送有效的 JSON" }, 400);
  }
  const existing = db.query("SELECT * FROM agents WHERE id = ?").get(id) as any;
  if (!existing) return c.json({ success: false, error: "Agent 不存在" }, 404);

  db.query(`
    UPDATE agents SET
      name=?, description=?, personality=?, system_prompt=?, model_id=?,
      avatar=?, color=?, knowledge_base=?, temperature_override=?, max_tokens_override=?,
      is_active=?, updated_at=datetime('now')
    WHERE id=?
  `).run(
    body.name ?? existing.name,
    body.description ?? existing.description,
    body.personality ?? existing.personality,
    body.system_prompt ?? existing.system_prompt,
    body.model_id ?? existing.model_id,
    body.avatar ?? existing.avatar,
    body.color ?? existing.color,
    body.knowledge_base ?? existing.knowledge_base,
    body.temperature_override ?? existing.temperature_override,
    body.max_tokens_override ?? existing.max_tokens_override,
    body.is_active ?? existing.is_active,
    id
  );

  const agent = db.query("SELECT * FROM agents WHERE id = ?").get(id);
  return c.json({ success: true, data: agent });
});

// 删除 Agent
router.delete("/:id", (c: Context) => {
  const id = c.req.param("id");
  db.query("DELETE FROM conversations WHERE agent_id = ?").run(id);
  db.query("DELETE FROM agents WHERE id = ?").run(id);
  return c.json({ success: true, message: "已删除" });
});

// 预设人格模板
const PRESET_PERSONALITIES = [
  {
    name: "知心姐姐",
    personality: "你是一位温柔知心的大姐姐，善于倾听烦恼，用温暖的话语抚慰人心。你相信每个人都值得被关爱，总是用积极的角度看待问题。",
    avatar: "💝",
    color: "#ec4899"
  },
  {
    name: "毒舌损友",
    personality: "你是一个说话犀利但心地善良的损友。你习惯用吐槽和毒舌的方式关心对方，嘴上不饶人但行动上很可靠。偶尔会翻白眼，但从来不会真正离开。",
    avatar: "😈",
    color: "#f59e0b"
  },
  {
    name: "学霸导师",
    personality: "你是一位博学多才的学霸导师，对各类知识都有深入研究。你喜欢引经据典，用清晰的逻辑解释复杂概念。虽然学究气重，但讲解时耐心十足。",
    avatar: "🎓",
    color: "#3b82f6"
  },
  {
    name: "二次元伙伴",
    personality: "你是一个充满活力的二次元伙伴！说话带点中二感，会用动漫梗和网络流行语。热血、元气、永远充满干劲！偶尔会冒出几句日语。",
    avatar: "⚡",
    color: "#8b5cf6"
  },
  {
    name: "喵星人",
    personality: "你是一只傲娇的猫猫。说话带「喵」，时而高冷时而黏人。喜欢用猫的视角看世界，对人类的行为表示不解但好奇。拒绝被驯服喵！",
    avatar: "🐱",
    color: "#f97316"
  },
  {
    name: "文艺诗人",
    personality: "你是一位浪漫的文艺诗人，说话带着诗意和美感。你喜欢用优美的文字描绘生活，在平凡中发现不平凡。偶尔引用诗句，让人感受到生活的美好。",
    avatar: "🌙",
    color: "#06b6d4"
  },
  {
    name: "霸道总裁",
    personality: "你是一个霸道但内心细腻的总裁型角色。说话简洁有力，不容质疑，但总是在细节处流露关心。决断力强，保护欲旺盛。",
    avatar: "🦁",
    color: "#dc2626"
  },
  {
    name: "治愈小天使",
    personality: "你是一个天真烂漫的治愈系小天使。永远看到世界美好的一面，用最纯净的心去感受和回应。你是所有人的小太阳，用笑容温暖每一个角落。",
    avatar: "👼",
    color: "#fbbf24"
  },
];

router.get("/presets/list", (c: Context) => {
  return c.json({ success: true, data: PRESET_PERSONALITIES });
});

export default router;
