/**
 * 微信消息集成模块
 *
 * 支持方案：
 * 1. 企业微信 (WeCom) Webhook — 官方支持，合规
 * 2. 微信公众号 (Official Account) — 需要认证的公众号
 *
 * 使用方式：
 * - 企业微信：创建群机器人 → 获取 Webhook URL → 填入配置
 * - 公众号：配置 appId/appSecret → 通过模板消息发送
 */

import db from "../db";

interface WechatConfig {
  type: "wecom" | "official_account";
  // 企业微信 Webhook
  webhook_url?: string;
  // 公众号
  app_id?: string;
  app_secret?: string;
  // 通用
  name?: string;
}

/**
 * 通过企业微信 Webhook 发送消息
 */
export async function sendWecomMessage(integrationId: string, content: string): Promise<{ success: boolean; message: string }> {
  const integration = db.query("SELECT * FROM integrations WHERE id = ? AND platform = 'wechat'").get(integrationId) as any;
  if (!integration) return { success: false, message: "微信集成未找到" };
  if (!integration.is_enabled) return { success: false, message: "微信集成未启用" };

  const config: WechatConfig = JSON.parse(integration.config || "{}");

  if (config.type === "wecom" && config.webhook_url) {
    try {
      const resp = await fetch(config.webhook_url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          msgtype: "text",
          text: {
            content: content.slice(0, 2048),
          },
        }),
      });

      const result = await resp.json() as any;
      if (result.errcode === 0) {
        return { success: true, message: "企业微信消息发送成功" };
      }
      return { success: false, message: `发送失败: ${result.errmsg}` };
    } catch (e: any) {
      return { success: false, message: `发送异常: ${e.message}` };
    }
  }

  if (config.type === "official_account" && config.app_id && config.app_secret) {
    try {
      // 获取 access_token
      const tokenResp = await fetch(
        `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${config.app_id}&secret=${config.app_secret}`
      );
      const tokenData = await tokenResp.json() as any;

      if (!tokenData.access_token) {
        return { success: false, message: `获取微信 token 失败: ${tokenData.errmsg}` };
      }

      // 注意：公众号需要用户先关注，且需要用户的 openid 才能发送客服消息
      // 这里留空，实际使用需要从对话的 external_user_id 获取 openid
      return {
        success: false,
        message: "公众号发送需要用户的 openid。请确保对话关联了有效的微信用户。",
      };
    } catch (e: any) {
      return { success: false, message: `微信 API 调用异常: ${e.message}` };
    }
  }

  return { success: false, message: "微信配置不完整" };
}

/**
 * 处理收到的微信消息（Webhook 回调）
 */
export interface IncomingWechatMessage {
  from_user: string;
  content: string;
  message_type: string;
  raw: any;
}

export function parseWecomCallback(body: any): IncomingWechatMessage | null {
  // 企业微信消息回调解析
  if (body.msgtype === "text" && body.text?.content) {
    return {
      from_user: body.from?.userid || "unknown",
      content: body.text.content,
      message_type: "text",
      raw: body,
    };
  }
  return null;
}
