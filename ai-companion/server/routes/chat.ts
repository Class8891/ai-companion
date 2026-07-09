import { Hono } from "hono";
import type { Context } from "hono";
import db from "../db";

const router = new Hono();

// 获取系统配置
function getSetting(key: string, fallback: string): string {
  const row = db.query("SELECT value FROM settings WHERE key = ?").get(key) as any;
  return row?.value ?? fallback;
}

// ============================================================
// 对话会话
// ============================================================

// 获取所有对话
router.get("/conversations", (c: Context) => {
  try {
    const agentId = c.req.query("agent_id");
    let conversations;
    if (agentId) {
      conversations = db.query(
        "SELECT c.*, a.name as agent_name, a.avatar as agent_avatar FROM conversations c LEFT JOIN agents a ON c.agent_id = a.id WHERE c.agent_id = ? ORDER BY c.updated_at DESC"
      ).all(agentId);
    } else {
      conversations = db.query(
        "SELECT c.*, a.name as agent_name, a.avatar as agent_avatar FROM conversations c LEFT JOIN agents a ON c.agent_id = a.id ORDER BY c.updated_at DESC"
      ).all();
    }
    return c.json({ success: true, data: conversations });
  } catch (e: any) {
    console.error(`[chat] 查询对话列表失败: ${e.message}`);
    return c.json({ success: false, error: `查询对话失败: ${e.message}` }, 500);
  }
});

// 创建对话
router.post("/conversations", async (c: Context) => {
  const body = await c.req.json();
  const id = crypto.randomUUID();
  const agentId = body.agent_id;

  const agent = db.query("SELECT * FROM agents WHERE id = ?").get(agentId);
  if (!agent) return c.json({ success: false, error: "Agent 不存在" }, 400);

  db.query(`
    INSERT INTO conversations (id, agent_id, title, platform, external_user_id)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, agentId, body.title || "新对话", body.platform || "web", body.external_user_id || "");

  const conv = db.query(
    "SELECT c.*, a.name as agent_name, a.avatar as agent_avatar FROM conversations c LEFT JOIN agents a ON c.agent_id = a.id WHERE c.id = ?"
  ).get(id);
  return c.json({ success: true, data: conv }, 201);
});

// 删除对话
router.delete("/conversations/:id", (c: Context) => {
  const id = c.req.param("id");
  db.query("DELETE FROM conversations WHERE id = ?").run(id);
  return c.json({ success: true, message: "已删除" });
});

// ============================================================
// 消息
// ============================================================

// 获取对话消息
router.get("/messages/:conversationId", (c: Context) => {
  try {
    const conversationId = c.req.param("conversationId");
    const limit = parseInt(c.req.query("limit") || "50");
    const messages = db.query(
      "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC LIMIT ?"
    ).all(conversationId, limit);
    return c.json({ success: true, data: messages });
  } catch (e: any) {
    console.error(`[chat] 查询消息失败: ${e.message}`);
    return c.json({ success: false, error: `查询消息失败: ${e.message}` }, 500);
  }
});

// 发送消息 (核心 AI 对话)
router.post("/send", async (c: Context) => {
  const body = await c.req.json();
  const { conversation_id, agent_id, message } = body;

  if (!message?.trim()) return c.json({ success: false, error: "消息不能为空" }, 400);

  let conv: any;

  // 获取或创建对话
  if (conversation_id) {
    conv = db.query(
      "SELECT c.*, a.name as agent_name, a.avatar as agent_avatar, a.personality, a.system_prompt, a.model_id, a.color, a.knowledge_base, a.temperature_override, a.max_tokens_override FROM conversations c LEFT JOIN agents a ON c.agent_id = a.id WHERE c.id = ?"
    ).get(conversation_id);
  }

  if (!conv && agent_id) {
    const agent = db.query("SELECT * FROM agents WHERE id = ?").get(agent_id) as any;
    if (!agent) return c.json({ success: false, error: "Agent 不存在" }, 400);
    const cid = crypto.randomUUID();
    db.query(
      "INSERT INTO conversations (id, agent_id, title, platform) VALUES (?, ?, ?, ?)"
    ).run(cid, agent_id, message.slice(0, 30), "web");
    conv = db.query(
      "SELECT c.*, a.name as agent_name, a.avatar as agent_avatar, a.personality, a.system_prompt, a.model_id, a.color, a.knowledge_base, a.temperature_override, a.max_tokens_override FROM conversations c LEFT JOIN agents a ON c.agent_id = a.id WHERE c.id = ?"
    ).get(cid);
  }

  if (!conv) return c.json({ success: false, error: "对话不存在" }, 404);

  // 获取模型配置
  const model = db.query("SELECT * FROM models WHERE id = ?").get((conv as any).model_id) as any;
  if (!model) return c.json({ success: false, error: "模型配置不存在" }, 500);
  if (!model.api_key) return c.json({ success: false, error: "模型 API Key 未配置" }, 500);

  // 保存用户消息
  db.query(
    "INSERT INTO messages (conversation_id, role, content) VALUES (?, ?, ?)"
  ).run((conv as any).id, "user", message);

  // 构建消息历史
  const maxHistory = parseInt(getSetting("max_conversation_history", "20"));
  const history = db.query(
    "SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY created_at DESC LIMIT ?"
  ).all((conv as any).id, maxHistory) as { role: string; content: string }[];

  // 当前对话可能没有完整上下文时自动生成标题
  const msgCount = db.query(
    "SELECT COUNT(*) as cnt FROM messages WHERE conversation_id = ?"
  ).get((conv as any).id) as any;
  if (msgCount?.cnt === 1) {
    db.query(
      "UPDATE conversations SET title = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(message.slice(0, 30), (conv as any).id);
  }

  const systemPrompt = (conv as any).knowledge_base
    ? `${(conv as any).system_prompt || (conv as any).personality}\n\n参考知识库：\n${(conv as any).knowledge_base}`
    : ((conv as any).system_prompt || (conv as any).personality);

  const messages = [
    { role: "system", content: systemPrompt },
    ...history.reverse().map((m: any) => ({ role: m.role, content: m.content })),
  ];

  // 构建 API URL（统一处理千问等特殊路径）
  function buildChatUrl(baseUrl: string): string {
    let url = baseUrl.trim().replace(/\/+$/, "");
    if (url.endsWith("/v1")) return `${url}/chat/completions`;
    if (url.includes("/compatible-mode/v1")) return `${url}/chat/completions`;
    return `${url}/v1/chat/completions`;
  }

  // 调用 AI 模型
  try {
    const chatUrl = buildChatUrl(model.api_base);
    const temperature = (conv as any).temperature_override || model.temperature || 0.7;
    const maxTokens = (conv as any).max_tokens_override || model.max_tokens || 2048;

    const startTime = Date.now();
    console.log(`[chat] 调用 ${model.name} → ${chatUrl} (${model.model_name})`);

    const resp = await fetch(chatUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${model.api_key}`,
      },
      body: JSON.stringify({
        model: model.model_name,
        messages,
        temperature,
        max_tokens: maxTokens,
        stream: false,
      }),
      signal: AbortSignal.timeout(60000),
    });

    const elapsed = Date.now() - startTime;
    console.log(`[chat] 响应状态: ${resp.status} (${elapsed}ms)`);

    if (!resp.ok) {
      const errText = await resp.text();
      let errMsg = errText;
      try {
        const errJson = JSON.parse(errText);
        errMsg = errJson.error?.message || errJson.message || errText;
      } catch {}
      console.error(`[chat] API 错误 (${resp.status}): ${errMsg.slice(0, 200)}`);
      return c.json({
        success: false,
        error: `AI 调用失败 [${resp.status}]: ${errMsg.slice(0, 300)}`,
        detail: { status: resp.status, url: chatUrl, model: model.model_name }
      }, 500);
    }

    const data = await resp.json() as any;
    const reply = data.choices?.[0]?.message?.content || "";
    const tokenUsage = data.usage?.total_tokens || 0;

    if (!reply) {
      console.error(`[chat] 响应无内容: ${JSON.stringify(data).slice(0, 200)}`);
      return c.json({ success: false, error: "AI 未返回内容，请检查模型配置" }, 500);
    }

    console.log(`[chat] 回复 (${reply.length} 字, ${tokenUsage} tokens)`);

    // 保存 AI 回复
    db.query(
      "INSERT INTO messages (conversation_id, role, content, token_count) VALUES (?, ?, ?, ?)"
    ).run((conv as any).id, "assistant", reply, tokenUsage);

    // 更新对话时间
    db.query(
      "UPDATE conversations SET updated_at = datetime('now') WHERE id = ?"
    ).run((conv as any).id);

    return c.json({
      success: true,
      data: {
        conversation_id: (conv as any).id,
        reply,
        token_usage: tokenUsage,
        model: model.model_name,
      },
    });
  } catch (e: any) {
    const errMsg = e.name === "TimeoutError" ? "请求超时 (60s)" : e.message;
    console.error(`[chat] 异常: ${errMsg}`);
    return c.json({
      success: false,
      error: `AI 调用异常: ${errMsg}`,
      detail: { model: model.model_name }
    }, 500);
  }
});

// 获取对话统计
router.get("/stats", (c: Context) => {
  try {
    const totalConvs = (db.query("SELECT COUNT(*) as cnt FROM conversations").get() as any)?.cnt || 0;
    const totalMsgs = (db.query("SELECT COUNT(*) as cnt FROM messages").get() as any)?.cnt || 0;
    const totalTokens = (db.query("SELECT COALESCE(SUM(token_count),0) as cnt FROM messages").get() as any)?.cnt || 0;
    const todayMsgs = (db.query(
      "SELECT COUNT(*) as cnt FROM messages WHERE date(created_at) = date('now')"
    ).get() as any)?.cnt || 0;

    return c.json({
      success: true,
      data: { total_conversations: totalConvs, total_messages: totalMsgs, total_tokens: totalTokens, today_messages: todayMsgs },
    });
  } catch (e: any) {
    console.error(`[chat] 统计查询失败: ${e.message}`);
    return c.json({ success: false, error: `统计查询失败: ${e.message}` }, 500);
  }
});

export default router;
