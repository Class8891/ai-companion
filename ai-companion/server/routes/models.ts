import { Hono } from "hono";
import type { Context } from "hono";
import db from "../db";

const router = new Hono();

// ---- 辅助函数 -------------------------------------------------

/** 规范化 API 基础 URL，避免路径重复拼接 */
function normalizeBaseUrl(input: string): string {
  let url = input.trim().replace(/\/+$/, ""); // 去掉尾部斜杠
  // 如果已包含 /v1，不再追加
  return url;
}

/** 构建 chat completions 端点 */
function buildChatUrl(baseUrl: string): string {
  const url = normalizeBaseUrl(baseUrl);
  // 已经以 /v1 结尾
  if (url.endsWith("/v1")) return `${url}/chat/completions`;
  // 含 /compatible-mode/v1 (千问)
  if (url.includes("/compatible-mode/v1")) return `${url}/chat/completions`;
  // 默认追加 /v1
  return `${url}/v1/chat/completions`;
}

/** 日志输出 */
function log(level: string, msg: string, detail?: any) {
  const ts = new Date().toISOString().slice(11, 19);
  const prefix = `[${ts}] [${level}]`;
  if (detail !== undefined) {
    console.log(prefix, msg, typeof detail === "string" ? detail.slice(0, 300) : detail);
  } else {
    console.log(prefix, msg);
  }
}

// ---- CRUD ----------------------------------------------------

// 获取所有模型
router.get("/", (c: Context) => {
  try {
    const models = db.query("SELECT * FROM models ORDER BY created_at DESC").all();
    return c.json({ success: true, data: models });
  } catch (e: any) {
    log("ERROR", `查询模型列表失败: ${e.message}`);
    return c.json({ success: false, error: `数据库查询失败: ${e.message}` }, 500);
  }
});

// 获取单个模型
router.get("/:id", (c: Context) => {
  try {
    const id = c.req.param("id");
    const model = db.query("SELECT * FROM models WHERE id = ?").get(id);
    if (!model) return c.json({ success: false, error: "模型不存在" }, 404);
    return c.json({ success: true, data: model });
  } catch (e: any) {
    log("ERROR", `查询模型详情失败: ${e.message}`);
    return c.json({ success: false, error: `数据库查询失败: ${e.message}` }, 500);
  }
});

// 创建模型
router.post("/", async (c: Context) => {
  let body: any;
  try { body = await c.req.json(); } catch {
    return c.json({ success: false, error: "请求体格式错误，请发送有效的 JSON" }, 400);
  }

  // 输入校验
  if (!body.name || !body.name.trim()) {
    return c.json({ success: false, error: "模型名称不能为空" }, 400);
  }
  if (!body.api_base || !/^https?:\/\/.+/.test(body.api_base)) {
    return c.json({ success: false, error: "API 地址不能为空且必须以 http:// 或 https:// 开头" }, 400);
  }
  if (!body.api_key || !body.api_key.trim()) {
    return c.json({ success: false, error: "API Key 不能为空" }, 400);
  }
  if (!body.model_name || !body.model_name.trim()) {
    return c.json({ success: false, error: "模型名称不能为空（如 qwen-plus、deepseek-chat）" }, 400);
  }

  const id = body.id || crypto.randomUUID();
  log("INFO", `正在创建模型: ${body.name} (${body.model_name})`);

  try {
    db.query(`
      INSERT INTO models (id, name, provider, api_base, api_key, model_name, max_tokens, temperature)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      body.name.trim(),
      body.provider || "openai",
      body.api_base.trim(),
      body.api_key.trim(),
      body.model_name.trim(),
      body.max_tokens || 4096,
      body.temperature ?? 0.7
    );
    const model = db.query("SELECT * FROM models WHERE id = ?").get(id);
    log("INFO", `模型已创建: ${(model as any).name} (${(model as any).model_name})`);
    return c.json({ success: true, data: model }, 201);
  } catch (e: any) {
    log("ERROR", `创建模型失败: ${e.message}`);
    return c.json({ success: false, error: `数据库写入失败: ${e.message}` }, 400);
  }
});

// 更新模型
router.put("/:id", async (c: Context) => {
  const id = c.req.param("id");
  let body: any;
  try { body = await c.req.json(); } catch {
    return c.json({ success: false, error: "请求体格式错误，请发送有效的 JSON" }, 400);
  }

  const existing = db.query("SELECT * FROM models WHERE id = ?").get(id);
  if (!existing) return c.json({ success: false, error: "模型不存在" }, 404);

  // 输入校验
  if (body.name !== undefined && !body.name.trim()) {
    return c.json({ success: false, error: "模型名称不能为空" }, 400);
  }
  if (body.api_base !== undefined && !/^https?:\/\/.+/.test(body.api_base)) {
    return c.json({ success: false, error: "API 地址必须以 http:// 或 https:// 开头" }, 400);
  }

  log("INFO", `正在更新模型: ${id}`);

  try {
    db.query(`
      UPDATE models SET name=?, provider=?, api_base=?, api_key=?, model_name=?,
      max_tokens=?, temperature=?, is_active=?, updated_at=datetime('now')
      WHERE id=?
    `).run(
      body.name ?? (existing as any).name,
      body.provider ?? (existing as any).provider,
      body.api_base ?? (existing as any).api_base,
      body.api_key ?? (existing as any).api_key,
      body.model_name ?? (existing as any).model_name,
      body.max_tokens ?? (existing as any).max_tokens,
      body.temperature ?? (existing as any).temperature,
      body.is_active ?? (existing as any).is_active,
      id
    );

    const model = db.query("SELECT * FROM models WHERE id = ?").get(id);
    log("INFO", `模型已更新: ${(model as any).name}`);
    return c.json({ success: true, data: model });
  } catch (e: any) {
    log("ERROR", `更新模型失败: ${e.message}`);
    return c.json({ success: false, error: `数据库更新失败: ${e.message}` }, 400);
  }
});

// 删除模型
router.delete("/:id", (c: Context) => {
  const id = c.req.param("id");
  db.query("DELETE FROM models WHERE id = ?").run(id);
  return c.json({ success: true, message: "已删除" });
});

// ---- 连接测试 (核心修复) ---------------------------------------

router.post("/:id/test", async (c: Context) => {
  const id = c.req.param("id");
  const model = db.query("SELECT * FROM models WHERE id = ?").get(id) as any;
  if (!model) return c.json({ success: false, error: "模型不存在" }, 404);

  if (!model.api_key || model.api_key.trim() === "") {
    db.query(
      "UPDATE models SET connection_status='error', connection_message='未配置 API Key', last_tested=datetime('now') WHERE id=?"
    ).run(id);
    return c.json({ success: false, error: "请先配置 API Key" });
  }

  // 标记为测试中
  db.query(
    "UPDATE models SET connection_status='testing', connection_message='正在测试...', last_tested=datetime('now') WHERE id=?"
  ).run(id);

  const url = buildChatUrl(model.api_base);

  log("TEST", `开始测试 → ${model.name}`);
  log("TEST", `  端点: ${url}`);
  log("TEST", `  模型: ${model.model_name}`);
  log("TEST", `  API Key: ${model.api_key.slice(0, 8)}...${model.api_key.slice(-4)}`);

  try {
    const startTime = Date.now();
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${model.api_key}`,
      },
      body: JSON.stringify({
        model: model.model_name,
        messages: [{ role: "user", content: "你好，请回复'连接成功'" }],
        max_tokens: 20,
        temperature: 0,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const elapsed = Date.now() - startTime;
    const respText = await resp.text();

    log("TEST", `  响应状态: ${resp.status} (${elapsed}ms)`);
    log("TEST", `  响应体:`, respText.slice(0, 200));

    if (!resp.ok) {
      // 解析常见错误
      let errMsg = "";
      try {
        const errJson = JSON.parse(respText);
        errMsg = errJson.error?.message || errJson.message || respText;
      } catch {
        errMsg = respText;
      }

      const shortMsg = errMsg.slice(0, 200);
      db.query(
        "UPDATE models SET connection_status='error', connection_message=?, last_tested=datetime('now') WHERE id=?",
      ).run(`[${resp.status}] ${shortMsg}`, id);

      return c.json({
        success: false,
        error: `连接失败 (${resp.status}): ${shortMsg}`,
        detail: { status: resp.status, url, elapsed_ms: elapsed }
      });
    }

    // 成功：验证响应格式
    const data = JSON.parse(respText);
    const reply = data.choices?.[0]?.message?.content || "";
    if (!reply) {
      db.query(
        "UPDATE models SET connection_status='error', connection_message='响应格式异常：未返回有效内容', last_tested=datetime('now') WHERE id=?"
      ).run(id);
      return c.json({ success: false, error: "响应格式异常：API 返回了 200 但没有有效内容", detail: { raw: respText.slice(0, 200) } });
    }

    db.query(
      "UPDATE models SET connection_status='ok', connection_message=?, last_tested=datetime('now') WHERE id=?",
    ).run(`连接成功 (${elapsed}ms)，模型回复: ${reply.slice(0, 50)}`, id);

    log("OK", `  测试通过 → ${reply.slice(0, 50)}`);

    return c.json({
      success: true,
      message: "连接成功！",
      detail: { reply, model: model.model_name, elapsed_ms: elapsed, url }
    });

  } catch (e: any) {
    const errMsg = e.name === "TimeoutError" ? "请求超时 (15s)，请检查 API 地址是否正确或网络是否可达" : e.message;

    log("ERROR", `  测试异常: ${errMsg}`);

    db.query(
      "UPDATE models SET connection_status='error', connection_message=?, last_tested=datetime('now') WHERE id=?",
    ).run(errMsg.slice(0, 200), id);

    return c.json({
      success: false,
      error: `连接异常: ${errMsg}`,
      detail: { url }
    });
  }
});

// 获取所有模型连接状态
router.get("/status/all", (c: Context) => {
  try {
    const models = db.query(
      "SELECT id, name, connection_status, connection_message, last_tested FROM models ORDER BY name"
    ).all();
    return c.json({ success: true, data: models });
  } catch (e: any) {
    log("ERROR", `查询连接状态失败: ${e.message}`);
    return c.json({ success: false, error: `查询失败: ${e.message}` }, 500);
  }
});

export default router;
