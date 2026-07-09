/**
 * QQ 消息集成模块
 *
 * 支持方案：
 * 1. QQ 开放平台 Bot API — 官方支持，需要认证
 *    https://bot.q.qq.com/
 * 2. 第三方桥接 — 通过 HTTP API 桥接到 QQ 客户端
 *
 * QQ Bot 接入流程：
 * 1. 在 QQ 开放平台 (https://q.qq.com) 创建机器人应用
 * 2. 获取 appId 和 appSecret/clientSecret
 * 3. 配置此模块的 app_id 和 client_secret
 * 4. 在开放平台配置回调地址为: {your-server}/api/integrations/qq/webhook
 */

import db from "../db";

interface QQConfig {
  app_id: string;
  client_secret: string;
  bot_type?: "official" | "third_party";
  api_host?: string;
}

/**
 * 获取 QQ Bot access_token
 */
async function getQQAccessToken(config: QQConfig): Promise<string | null> {
  try {
    const host = config.api_host || "https://bots.qq.com";
    const resp = await fetch(`${host}/app/getAppAccessToken`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        appId: config.app_id,
        clientSecret: config.client_secret,
      }),
    });
    const data = await resp.json() as any;
    return data.access_token || null;
  } catch {
    return null;
  }
}

/**
 * 通过 QQ Bot API 发送消息
 */
export async function sendQQMessage(
  integrationId: string,
  openid: string,
  content: string
): Promise<{ success: boolean; message: string }> {
  const integration = db.query(
    "SELECT * FROM integrations WHERE id = ? AND platform = 'qq'"
  ).get(integrationId) as any;
  if (!integration) return { success: false, message: "QQ 集成未找到" };
  if (!integration.is_enabled) return { success: false, message: "QQ 集成未启用" };

  const config: QQConfig = JSON.parse(integration.config || "{}");

  if (!config.app_id || !config.client_secret) {
    return { success: false, message: "QQ Bot 配置不完整，需要 app_id 和 client_secret" };
  }

  const token = await getQQAccessToken(config);
  if (!token) {
    return { success: false, message: "获取 QQ access_token 失败" };
  }

  try {
    const host = config.api_host || "https://api.sgroup.qq.com";

    // 发送消息
    const resp = await fetch(
      `${host}/v2/users/${openid}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `QQBot ${token}`,
        },
        body: JSON.stringify({
          content: content.slice(0, 2000),
          msg_type: 0, // 0 = 文本消息
          msg_id: crypto.randomUUID(),
        }),
      }
    );

    if (resp.ok) {
      return { success: true, message: "QQ 消息发送成功" };
    }
    const err = await resp.json() as any;
    return { success: false, message: `发送失败: ${err.message || resp.status}` };
  } catch (e: any) {
    return { success: false, message: `QQ API 调用异常: ${e.message}` };
  }
}

/**
 * 通过第三方 HTTP API 发送消息（如 go-cqhttp 等）
 */
export async function sendQQThirdPartyMessage(
  integrationId: string,
  targetId: string,
  targetType: "user" | "group",
  content: string
): Promise<{ success: boolean; message: string }> {
  const integration = db.query(
    "SELECT * FROM integrations WHERE id = ? AND platform = 'qq'"
  ).get(integrationId) as any;
  if (!integration?.is_enabled) return { success: false, message: "QQ 集成未启用" };

  const config: QQConfig = JSON.parse(integration.config || "{}");

  if (config.bot_type !== "third_party") {
    return { success: false, message: "请将 bot_type 设置为 third_party" };
  }

  if (!config.api_host) {
    return { success: false, message: "请配置第三方 API 地址 (api_host)" };
  }

  try {
    const endpoint = targetType === "group"
      ? `${config.api_host}/send_group_msg`
      : `${config.api_host}/send_private_msg`;

    const resp = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        targetType === "group"
          ? { group_id: parseInt(targetId), message: content }
          : { user_id: parseInt(targetId), message: content }
      ),
    });

    const data = await resp.json() as any;
    if (data.status === "ok") {
      return { success: true, message: "QQ 消息发送成功" };
    }
    return { success: false, message: `发送失败: ${data.msg || JSON.stringify(data)}` };
  } catch (e: any) {
    return { success: false, message: `QQ 第三方 API 异常: ${e.message}` };
  }
}

/**
 * 向绑定的 QQ 用户发送消息（自动判断类型）
 */
export async function sendQQAuto(
  integrationId: string,
  externalUserId: string,
  content: string
): Promise<{ success: boolean; message: string }> {
  const integration = db.query(
    "SELECT * FROM integrations WHERE id = ? AND platform = 'qq'"
  ).get(integrationId) as any;

  if (!integration) return { success: false, message: "QQ 集成未找到" };

  const config: QQConfig = JSON.parse(integration.config || "{}");

  if (config.bot_type === "third_party") {
    // 判断是群聊还是私聊（通过 ID 格式判断）
    const targetType = externalUserId.startsWith("group_") ? "group" : "user";
    const targetId = externalUserId.replace(/^(group_|user_)/, "");
    return sendQQThirdPartyMessage(integrationId, targetId, targetType, content);
  }

  return sendQQMessage(integrationId, externalUserId, content);
}
