import React, { useEffect, useState, useCallback } from "react";

interface Integration {
  id: string; platform: string; name: string; config: string;
  agent_id: string; agent_name: string; agent_avatar: string;
  is_enabled: number;
}

interface Agent { id: string; name: string; }

export default function Integrations() {
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddPanel, setShowAddPanel] = useState<"wechat" | "qq" | null>(null);
  const [editId, setEditId] = useState<string | null>(null);

  // 表单
  const [wechatForm, setWechatForm] = useState({
    name: "", type: "wecom", webhook_url: "", app_id: "", app_secret: "", agent_id: "",
  });
  const [qqForm, setQQForm] = useState({
    name: "", app_id: "", client_secret: "", bot_type: "official", api_host: "", agent_id: "",
  });

  const fetchData = useCallback(async () => {
    const [iRes, aRes] = await Promise.all([
      fetch("/api/integrations"), fetch("/api/agents"),
    ]);
    const [iData, aData] = await Promise.all([iRes.json(), aRes.json()]);
    setIntegrations(iData.data || []);
    setAgents(aData.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleSaveWechat = async () => {
    const body = {
      id: editId || crypto.randomUUID(),
      platform: "wechat",
      name: wechatForm.name || "微信集成",
      agent_id: wechatForm.agent_id || null,
      is_enabled: 1,
      config: {
        type: wechatForm.type,
        webhook_url: wechatForm.webhook_url,
        app_id: wechatForm.app_id,
        app_secret: wechatForm.app_secret,
      },
    };

    await fetch("/api/integrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    setShowAddPanel(null); setEditId(null);
    setWechatForm({ name: "", type: "wecom", webhook_url: "", app_id: "", app_secret: "", agent_id: "" });
    fetchData();
  };

  const handleSaveQQ = async () => {
    const body = {
      id: editId || crypto.randomUUID(),
      platform: "qq",
      name: qqForm.name || "QQ 集成",
      agent_id: qqForm.agent_id || null,
      is_enabled: 1,
      config: {
        app_id: qqForm.app_id,
        client_secret: qqForm.client_secret,
        bot_type: qqForm.bot_type,
        api_host: qqForm.api_host || (qqForm.bot_type === "official" ? "https://api.sgroup.qq.com" : ""),
      },
    };

    await fetch("/api/integrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    setShowAddPanel(null); setEditId(null);
    setQQForm({ name: "", app_id: "", client_secret: "", bot_type: "official", api_host: "", agent_id: "" });
    fetchData();
  };

  const handleToggle = async (id: string) => {
    await fetch(`/api/integrations/${id}/toggle`, { method: "POST" });
    await fetchData();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("确定删除此集成？")) return;
    await fetch(`/api/integrations/${id}`, { method: "DELETE" });
    fetchData();
  };

  const handleEdit = (i: Integration) => {
    const config = JSON.parse(i.config || "{}");
    setEditId(i.id);
    if (i.platform === "wechat") {
      setWechatForm({
        name: i.name,
        type: config.type || "wecom",
        webhook_url: config.webhook_url || "",
        app_id: config.app_id || "",
        app_secret: config.app_secret || "",
        agent_id: i.agent_id || "",
      });
      setShowAddPanel("wechat");
    } else if (i.platform === "qq") {
      setQQForm({
        name: i.name,
        app_id: config.app_id || "",
        client_secret: config.client_secret || "",
        bot_type: config.bot_type || "official",
        api_host: config.api_host || "",
        agent_id: i.agent_id || "",
      });
      setShowAddPanel("qq");
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">🔌 外部集成</h1>
        <div className="flex gap-2">
          <button onClick={() => { setEditId(null); setShowAddPanel("wechat"); }}
            className="bg-green-600 hover:bg-green-700 px-4 py-2 rounded-lg text-sm font-medium transition-colors">
            + 微信集成
          </button>
          <button onClick={() => { setEditId(null); setShowAddPanel("qq"); }}
            className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-lg text-sm font-medium transition-colors">
            + QQ 集成
          </button>
        </div>
      </div>

      {/* 微信集成表单 */}
      {showAddPanel === "wechat" && (
        <div className="bg-surface-800 rounded-xl p-6 mb-6 animate-slide-up space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">💚 {editId ? "编辑" : "添加"}微信集成</h2>
            <button onClick={() => { setShowAddPanel(null); setEditId(null); }} className="text-gray-400 hover:text-gray-200">✕</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-400 mb-1">集成名称</label>
              <input value={wechatForm.name} onChange={e => setWechatForm({ ...wechatForm, name: e.target.value })}
                className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600" placeholder="例如: 我的企业微信群机器人" />
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">类型</label>
              <select value={wechatForm.type} onChange={e => setWechatForm({ ...wechatForm, type: e.target.value })}
                className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600">
                <option value="wecom">企业微信 Webhook</option>
                <option value="official_account">微信公众号</option>
              </select>
            </div>
            {wechatForm.type === "wecom" ? (
              <div className="md:col-span-2">
                <label className="block text-sm text-gray-400 mb-1">Webhook URL</label>
                <input value={wechatForm.webhook_url} onChange={e => setWechatForm({ ...wechatForm, webhook_url: e.target.value })}
                  className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600 font-mono"
                  placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=..." />
                <p className="text-xs text-gray-500 mt-1">在企业微信群中添加机器人 → 复制 Webhook 地址</p>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">App ID</label>
                  <input value={wechatForm.app_id} onChange={e => setWechatForm({ ...wechatForm, app_id: e.target.value })}
                    className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">App Secret</label>
                  <input type="password" value={wechatForm.app_secret} onChange={e => setWechatForm({ ...wechatForm, app_secret: e.target.value })}
                    className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600" />
                </div>
              </>
            )}
            <div>
              <label className="block text-sm text-gray-400 mb-1">关联 Agent（可选）</label>
              <select value={wechatForm.agent_id} onChange={e => setWechatForm({ ...wechatForm, agent_id: e.target.value })}
                className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600">
                <option value="">-- 不关联 --</option>
                {agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={handleSaveWechat}
              className="bg-green-600 hover:bg-green-700 px-6 py-2 rounded-lg text-sm font-medium">
              {editId ? "保存修改" : "添加集成"}
            </button>
          </div>
        </div>
      )}

      {/* QQ 集成表单 */}
      {showAddPanel === "qq" && (
        <div className="bg-surface-800 rounded-xl p-6 mb-6 animate-slide-up space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">🐧 {editId ? "编辑" : "添加"}QQ 集成</h2>
            <button onClick={() => { setShowAddPanel(null); setEditId(null); }} className="text-gray-400 hover:text-gray-200">✕</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-400 mb-1">集成名称</label>
              <input value={qqForm.name} onChange={e => setQQForm({ ...qqForm, name: e.target.value })}
                className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600" />
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">Bot 类型</label>
              <select value={qqForm.bot_type} onChange={e => setQQForm({ ...qqForm, bot_type: e.target.value })}
                className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600">
                <option value="official">QQ 官方 Bot</option>
                <option value="third_party">第三方桥接 (go-cqhttp 等)</option>
              </select>
            </div>
            {qqForm.bot_type === "official" ? (
              <>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Bot App ID</label>
                  <input value={qqForm.app_id} onChange={e => setQQForm({ ...qqForm, app_id: e.target.value })}
                    className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Client Secret</label>
                  <input type="password" value={qqForm.client_secret} onChange={e => setQQForm({ ...qqForm, client_secret: e.target.value })}
                    className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600" />
                  <p className="text-xs text-gray-500 mt-1">在 QQ 开放平台 bot.q.qq.com 获取</p>
                </div>
              </>
            ) : (
              <div className="md:col-span-2">
                <label className="block text-sm text-gray-400 mb-1">第三方 API 地址</label>
                <input value={qqForm.api_host} onChange={e => setQQForm({ ...qqForm, api_host: e.target.value })}
                  className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600 font-mono"
                  placeholder="http://localhost:5700" />
                <p className="text-xs text-gray-500 mt-1">go-cqhttp 或类似桥接的 HTTP API 地址</p>
              </div>
            )}
            <div>
              <label className="block text-sm text-gray-400 mb-1">关联 Agent（可选）</label>
              <select value={qqForm.agent_id} onChange={e => setQQForm({ ...qqForm, agent_id: e.target.value })}
                className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600">
                <option value="">-- 不关联 --</option>
                {agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={handleSaveQQ}
              className="bg-blue-600 hover:bg-blue-700 px-6 py-2 rounded-lg text-sm font-medium">
              {editId ? "保存修改" : "添加集成"}
            </button>
          </div>
        </div>
      )}

      {/* 集成列表 */}
      {loading ? (
        <div className="text-center py-12 text-gray-500 animate-pulse-soft">加载中...</div>
      ) : integrations.length === 0 ? (
        <div className="text-center py-12 bg-surface-800 rounded-xl">
          <div className="text-4xl mb-3">🔌</div>
          <p className="text-gray-400">还没有配置集成</p>
          <p className="text-sm text-gray-500 mt-1">点击「添加微信/QQ」开始</p>
        </div>
      ) : (
        <div className="space-y-3">
          {integrations.map((i) => {
            const config = JSON.parse(i.config || "{}");
            const platformLabel = i.platform === "wechat" ? "微信" : "QQ";
            const platformColor = i.platform === "wechat" ? "bg-green-600/20 text-green-400" : "bg-blue-600/20 text-blue-400";

            return (
              <div key={i.id} className="bg-surface-800 rounded-xl p-4">
                <div className="flex items-center gap-3">
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${platformColor}`}>
                    {i.platform === "wechat" ? "💚" : "🐧"} {platformLabel}
                  </span>
                  <span className={`w-2 h-2 rounded-full ${i.is_enabled ? "bg-green-400" : "bg-gray-500"}`} />
                  <div className="flex-1">
                    <span className="font-medium text-sm">{i.name}</span>
                    {i.agent_name && <span className="text-xs text-gray-400 ml-2">→ {i.agent_name}</span>}
                  </div>
                  <button onClick={() => handleToggle(i.id)}
                    className={`text-xs px-3 py-1.5 rounded-lg transition-colors ${
                      i.is_enabled ? "bg-red-900/30 text-red-400 hover:bg-red-900/50" : "bg-green-900/30 text-green-400 hover:bg-green-900/50"
                    }`}>
                    {i.is_enabled ? "停用" : "启用"}
                  </button>
                  <button onClick={() => handleEdit(i)}
                    className="text-xs bg-surface-700 hover:bg-surface-600 px-3 py-1.5 rounded-lg text-gray-300">编辑</button>
                  <button onClick={() => handleDelete(i.id)}
                    className="text-xs bg-surface-700 hover:bg-surface-600 px-3 py-1.5 rounded-lg text-gray-300">删除</button>
                </div>
                <div className="mt-2 text-xs text-gray-500">
                  {i.platform === "wechat" && config.webhook_url && (
                    <span className="font-mono">Webhook: {config.webhook_url.slice(0, 50)}...</span>
                  )}
                  {i.platform === "qq" && config.app_id && (
                    <span className="font-mono">App ID: {config.app_id}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
