import React, { useEffect, useState } from "react";

interface Status {
  models: number; agents: number; conversations: number;
  integrations: number; today_interactions: number; server_uptime: number;
}

export default function Dashboard() {
  const [status, setStatus] = useState<Status | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/config/status")
      .then((r) => r.json())
      .then((d) => { setStatus(d.data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const cards = [
    { label: "活跃模型", value: status?.models ?? "-", icon: "🧠", color: "from-violet-500 to-purple-600" },
    { label: "AI Agent", value: status?.agents ?? "-", icon: "🤖", color: "from-pink-500 to-rose-600" },
    { label: "对话数", value: status?.conversations ?? "-", icon: "💬", color: "from-cyan-500 to-blue-600" },
    { label: "活跃集成", value: status?.integrations ?? "-", icon: "🔌", color: "from-emerald-500 to-green-600" },
    { label: "今日交互", value: status?.today_interactions ?? "-", icon: "⚡", color: "from-amber-500 to-orange-600" },
  ];

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">📊 系统仪表盘</h1>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {[1,2,3,4,5].map(i => (
            <div key={i} className="bg-surface-800 rounded-xl p-5 animate-pulse-soft h-28" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
          {cards.map((c) => (
            <div key={c.label} className={`bg-gradient-to-br ${c.color} rounded-xl p-5 shadow-lg`}>
              <div className="text-3xl mb-2">{c.icon}</div>
              <div className="text-2xl font-bold">{c.value}</div>
              <div className="text-sm opacity-80">{c.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* 快速操作 */}
      <div className="bg-surface-800 rounded-xl p-6 mb-6">
        <h2 className="text-lg font-semibold mb-4">🚀 快速操作</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "添加模型", href: "#", icon: "🧠", desc: "配置新的 AI 模型 API" },
            { label: "创建 Agent", href: "#", icon: "🤖", desc: "设置新的人格 Agent" },
            { label: "开始聊天", href: "#", icon: "💬", desc: "与 Agent 对话" },
            { label: "连接微信", href: "#", icon: "💚", desc: "配置微信集成" },
            { label: "连接 QQ", href: "#", icon: "🐧", desc: "配置 QQ 集成" },
          ].map((item) => (
            <a
              key={item.label}
              href={item.href}
              onClick={(e) => {
                e.preventDefault();
                const pages = ["dashboard","models","agents","chat","integrations"];
                const idx = ["dashboard","models","agents","chat","integrations"].indexOf(
                  item.label === "添加模型" ? "models" :
                  item.label === "创建 Agent" || item.label === "管理 Agent" ? "agents" :
                  item.label === "开始聊天" ? "chat" :
                  item.label === "连接微信" || item.label === "连接 QQ" ? "integrations" : "dashboard"
                );
                window.dispatchEvent(new CustomEvent("navigate", { detail: pages[idx] }));
              }}
              className="bg-surface-700 hover:bg-surface-600 rounded-lg p-4 text-center transition-colors"
            >
              <div className="text-2xl mb-1">{item.icon}</div>
              <div className="font-medium text-sm">{item.label}</div>
              <div className="text-xs text-gray-400 mt-1">{item.desc}</div>
            </a>
          ))}
        </div>
      </div>

      {/* 使用指南 */}
      <div className="bg-surface-800 rounded-xl p-6">
        <h2 className="text-lg font-semibold mb-4">📖 快速上手指南</h2>
        <div className="space-y-4 text-sm text-gray-300">
          <div className="flex gap-3">
            <span className="text-primary-400 font-bold text-lg">1</span>
            <div>
              <p className="font-medium text-white">配置 AI 模型</p>
              <p>在「模型管理」中添加你的 API（支持 OpenAI、DeepSeek、通义千问等所有 OpenAI 兼容接口）</p>
            </div>
          </div>
          <div className="flex gap-3">
            <span className="text-primary-400 font-bold text-lg">2</span>
            <div>
              <p className="font-medium text-white">创建 AI Agent</p>
              <p>在「AI Agent」中设定人格、选择模型、编写 System Prompt，或直接使用预设人格模板</p>
            </div>
          </div>
          <div className="flex gap-3">
            <span className="text-primary-400 font-bold text-lg">3</span>
            <div>
              <p className="font-medium text-white">开始聊天</p>
              <p>在「聊天对话」中选择 Agent，享受 AI 陪伴，对话历史会自动保存</p>
            </div>
          </div>
          <div className="flex gap-3">
            <span className="text-primary-400 font-bold text-lg">4</span>
            <div>
              <p className="font-medium text-white">连接外部平台</p>
              <p>在「外部集成」中配置微信企业机器人或 QQ Bot，让 AI 陪伴延伸到社交平台</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
