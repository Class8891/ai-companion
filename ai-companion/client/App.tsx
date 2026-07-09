import React, { useState, useCallback } from "react";
import Dashboard from "./pages/Dashboard";
import Models from "./pages/Models";
import Agents from "./pages/Agents";
import ChatUI from "./pages/ChatUI";
import Integrations from "./pages/Integrations";

type Page = "dashboard" | "models" | "agents" | "chat" | "integrations";

const NAV_ITEMS: { key: Page; label: string; icon: string }[] = [
  { key: "dashboard", label: "仪表盘", icon: "📊" },
  { key: "models", label: "模型管理", icon: "🧠" },
  { key: "agents", label: "AI Agent", icon: "🤖" },
  { key: "chat", label: "聊天对话", icon: "💬" },
  { key: "integrations", label: "外部集成", icon: "🔌" },
];

export default function App() {
  const [page, setPage] = useState<Page>("dashboard");
  const [navCollapsed, setNavCollapsed] = useState(false);

  const renderPage = useCallback(() => {
    switch (page) {
      case "dashboard": return <Dashboard />;
      case "models": return <Models />;
      case "agents": return <Agents />;
      case "chat": return <ChatUI />;
      case "integrations": return <Integrations />;
    }
  }, [page]);

  return (
    <div className="flex h-screen">
      {/* 侧边导航 */}
      <nav className={`${navCollapsed ? "w-16" : "w-56"} bg-surface-950 border-r border-surface-700 flex flex-col transition-all duration-200 flex-shrink-0`}>
        <div className="p-4 flex items-center gap-3 border-b border-surface-700">
          <span className="text-2xl">🌸</span>
          {!navCollapsed && <span className="font-bold text-lg text-white">AI 陪伴</span>}
        </div>

        <div className="flex-1 py-3 space-y-1 px-2">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              onClick={() => setPage(item.key)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${
                page === item.key
                  ? "bg-primary-600/20 text-primary-300 font-medium"
                  : "text-gray-400 hover:text-gray-200 hover:bg-surface-800"
              }`}
            >
              <span className="text-lg">{item.icon}</span>
              {!navCollapsed && <span>{item.label}</span>}
            </button>
          ))}
        </div>

        <div className="p-3 border-t border-surface-700">
          <button
            onClick={() => setNavCollapsed(!navCollapsed)}
            className="w-full text-gray-500 hover:text-gray-300 text-sm py-1"
          >
            {navCollapsed ? "→" : "← 收起"}
          </button>
        </div>
      </nav>

      {/* 主内容区 */}
      <main className="flex-1 overflow-auto">
        <div key={page} className="animate-fade-in">
          {renderPage()}
        </div>
      </main>
    </div>
  );
}
