/**
 * AI 陪伴系统 — 主服务入口
 *
 * 基于 Hono 框架 + Bun 运行时
 * 提供：
 * - RESTful API（模型管理、Agent 管理、对话、集成）
 * - Web 管理后台（静态文件服务）
 * - 微信/QQ Webhook 回调
 */

import { Hono } from "hono";
import { cors } from "hono/cors";
import { serveStatic } from "hono/bun";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

import modelsRouter from "./routes/models";
import agentsRouter from "./routes/agents";
import chatRouter from "./routes/chat";
import integrationsRouter from "./routes/integrations";
import configRouter from "./routes/config";
import { sendWecomMessage } from "./integrations/wechat";
import { sendQQAuto } from "./integrations/qq";
import db from "./db";

// ============================================================
// 初始化数据库
// ============================================================
db.exec("SELECT 1");

// ============================================================
// 创建 Hono 应用
// ============================================================
const app = new Hono();

// CORS
app.use("*", cors());

// ============================================================
// 全局错误处理 — 确保所有异常都返回 JSON，而非 HTML
// ============================================================
app.onError((err, c) => {
  // 防御性提取：err 可能不是 Error 实例（throw "string" 或 Bun 内部异常）
  const msg: string = err instanceof Error ? err.message : String(err ?? "未知错误");
  const stackTop: string | undefined =
    err instanceof Error && typeof err.stack === "string"
      ? err.stack.split("\n")[0]
      : undefined;

  console.error(`[${new Date().toISOString().slice(11, 19)}] [ERROR] 未捕获异常:`, msg);
  if (stackTop) console.error("  Stack:", stackTop);

  return c.json({
    success: false,
    error: `服务器内部错误: ${msg}`,
    detail: process.env.NODE_ENV === "development" ? stackTop : undefined,
  }, 500);
});

// ============================================================
// API 路由
// ============================================================
app.route("/api/models", modelsRouter);
app.route("/api/agents", agentsRouter);
app.route("/api/chat", chatRouter);
app.route("/api/integrations", integrationsRouter);
app.route("/api/config", configRouter);

// ============================================================
// 微信 Webhook 回调
// ============================================================
app.post("/api/webhook/wechat", async (c) => {
  const body = await c.req.json();

  // 验证 URL（首次配置）
  if (body.echostr) {
    return c.text(body.echostr);
  }

  // 处理消息
  if (body.msgtype === "text" && body.text?.content) {
    // 异步处理，先返回 200
    const content = body.text.content;
    const userId = body.from?.userid || "unknown";

    // 查找启用的微信集成
    const wechatIntegration = db.query(
      "SELECT * FROM integrations WHERE platform = 'wechat' AND is_enabled = 1 LIMIT 1"
    ).get() as any;

    if (wechatIntegration) {
      // 异步回复
      setTimeout(async () => {
        try {
          // 获取关联的 Agent
          const agent = wechatIntegration.agent_id
            ? db.query("SELECT * FROM agents WHERE id = ?").get(wechatIntegration.agent_id) as any
            : null;

          if (agent) {
            // 调用 AI 生成回复并通过 Webhook 返回
            await sendWecomMessage(wechatIntegration.id, `收到你的消息：${content.slice(0, 50)}...\n正在思考中...`);
          }
        } catch (e) {
          console.error("WeChat auto-reply error:", e);
        }
      }, 100);
    }

    return c.text("success");
  }

  return c.text("ok");
});

// ============================================================
// QQ Webhook 回调
// ============================================================
app.post("/api/webhook/qq", async (c) => {
  const body = await c.req.json();

  // QQ Bot 验证
  if (body.op === 13) {
    // 验证回调
    return c.json({ plain_token: body.d?.plain_token, signature: "" });
  }

  // 消息事件 (op=0 为事件分发)
  if (body.op === 0 && body.t === "C2C_MESSAGE_CREATE") {
    const msg = body.d;
    const content = msg.content || "";
    const authorId = msg.author?.id;

    // 异步处理
    setTimeout(async () => {
      try {
        const qqIntegration = db.query(
          "SELECT * FROM integrations WHERE platform = 'qq' AND is_enabled = 1 LIMIT 1"
        ).get() as any;

        if (qqIntegration && authorId) {
          await sendQQAuto(qqIntegration.id, authorId, `收到你的消息~`);
        }
      } catch (e) {
        console.error("QQ auto-reply error:", e);
      }
    }, 100);

    return c.json({ op: 12, d: {} }); // HTTP Callback ACK
  }

  return c.json({ op: 12, d: {} });
});

// ============================================================
// 集成消息发送接口（供前端/其他服务调用）
// ============================================================
app.post("/api/integrate/send", async (c) => {
  const body = await c.req.json();
  const { integration_id, external_user_id, content } = body;

  if (!integration_id || !content) {
    return c.json({ success: false, error: "参数不完整" }, 400);
  }

  const integration = db.query(
    "SELECT * FROM integrations WHERE id = ? AND is_enabled = 1"
  ).get(integration_id) as any;

  if (!integration) {
    return c.json({ success: false, error: "集成未启用或不存在" }, 404);
  }

  if (integration.platform === "wechat") {
    const result = await sendWecomMessage(integration_id, content);
    return c.json(result);
  }

  if (integration.platform === "qq") {
    const target = external_user_id || "default";
    const result = await sendQQAuto(integration_id, target, content);
    return c.json(result);
  }

  return c.json({ success: false, error: `不支持的平台: ${integration.platform}` }, 400);
});

// ============================================================
// 静态文件服务（生产模式：服务构建后的前端文件）
// ============================================================
const CLIENT_DIST = join(import.meta.dir, "..", "client", "dist");

if (existsSync(CLIENT_DIST)) {
  // index.html
  app.get("/", async (c) => {
    const html = readFileSync(join(CLIENT_DIST, "index.html"), "utf-8");
    return c.html(html);
  });

  // 静态资源
  app.use("/assets/*", serveStatic({ root: CLIENT_DIST }));
  app.use("/*", serveStatic({ root: CLIENT_DIST }));

  console.log("[static] 已启用生产模式静态文件服务");
} else {
  app.get("/", (c) => {
    return c.html(`<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="UTF-8"><title>AI Companion</title></head>
<body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#0f172a;color:#e2e8f0">
<div style="text-align:center">
<h1>🌸 AI 陪伴系统</h1>
<p>后端服务运行中</p>
<p style="font-size:14px;opacity:0.6">请运行 <code>bun run dev:client</code> 启动管理后台</p>
<p style="font-size:14px;opacity:0.6">或运行 <code>bun run build:client</code> 构建生产版前端</p>
</div></body></html>`);
  });
}

// ============================================================
// 启动服务
// ============================================================
const port = parseInt(process.env.PORT || "3000");

export default {
  port,
  hostname: "0.0.0.0",
  fetch: app.fetch,
};

console.log(`
╔══════════════════════════════════════════╗
║     🌸  AI 陪伴系统  v1.0               ║
║     本地管理后台已启动                    ║
║     地址: http://localhost:${port}          ║
║     API:  http://localhost:${port}/api      ║
╚══════════════════════════════════════════╝
`);
