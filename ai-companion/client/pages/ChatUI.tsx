import React, { useEffect, useState, useRef, useCallback } from "react";

interface Agent { id: string; name: string; avatar: string; color: string; personality: string; }
interface Conv { id: string; agent_id: string; title: string; agent_name: string; agent_avatar: string; updated_at: string; }
interface Msg { id: number; role: string; content: string; created_at: string; }

export default function ChatUI() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [convs, setConvs] = useState<Conv[]>([]);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<string>("");
  const [selectedConv, setSelectedConv] = useState<string>("");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/agents").then(r => r.json()).then(d => setAgents(d.data || []));
  }, []);

  useEffect(() => {
    if (selectedAgent) {
      fetch(`/api/chat/conversations?agent_id=${selectedAgent}`)
        .then(r => r.json()).then(d => setConvs(d.data || []));
    } else {
      setConvs([]);
    }
    setSelectedConv("");
    setMessages([]);
  }, [selectedAgent]);

  const loadMessages = useCallback(async (convId: string) => {
    const res = await fetch(`/api/chat/messages/${convId}`);
    const data = await res.json();
    setMessages(data.data || []);
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
  }, []);

  useEffect(() => {
    if (selectedConv) loadMessages(selectedConv);
  }, [selectedConv, loadMessages]);

  const handleNewConv = async () => {
    if (!selectedAgent) return;
    setSelectedConv("");
    setMessages([]);
    setInput("");
  };

  const handleSend = async () => {
    if (!input.trim() || sending) return;

    const msg = input.trim();
    setInput("");
    setSending(true);

    // 乐观更新用户消息
    const tempUserMsg: Msg = { id: Date.now(), role: "user", content: msg, created_at: new Date().toISOString() };
    setMessages(prev => [...prev, tempUserMsg]);

    // 添加 AI 占位
    const tempAiMsg: Msg = { id: Date.now() + 1, role: "assistant", content: "思考中...", created_at: new Date().toISOString() };
    setMessages(prev => [...prev, tempAiMsg]);
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);

    try {
      const body: any = { message: msg, agent_id: selectedAgent };
      if (selectedConv) body.conversation_id = selectedConv;

      const res = await fetch("/api/chat/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      // 替换占位消息
      setMessages(prev => {
        const updated = [...prev];
        const idx = updated.findIndex(m => m.id === tempAiMsg.id);
        if (idx !== -1) {
          updated[idx] = {
            id: idx,
            role: "assistant",
            content: data.success ? data.data.reply : `❌ 错误: ${data.error}`,
            created_at: new Date().toISOString(),
          };
        }
        return updated;
      });

      // 更新会话列表
      if (data.success && data.data.conversation_id && !selectedConv) {
        setSelectedConv(data.data.conversation_id);
        // 刷新会话列表
        const convsRes = await fetch(`/api/chat/conversations?agent_id=${selectedAgent}`);
        const convsData = await convsRes.json();
        setConvs(convsData.data || []);
      }
    } catch (e: any) {
      setMessages(prev => {
        const updated = [...prev];
        const idx = updated.findIndex(m => m.id === tempAiMsg.id);
        if (idx !== -1) updated[idx] = { ...updated[idx], content: `❌ 网络错误: ${e.message}` };
        return updated;
      });
    }

    setSending(false);
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const currentAgent = agents.find(a => a.id === selectedAgent);

  return (
    <div className="flex h-[calc(100vh-0px)]">
      {/* 左侧：会话列表 */}
      <div className="w-64 bg-surface-950 border-r border-surface-700 flex flex-col flex-shrink-0">
        <div className="p-3 border-b border-surface-700">
          <label className="text-xs text-gray-500 mb-1 block">选择 Agent</label>
          <select value={selectedAgent} onChange={e => setSelectedAgent(e.target.value)}
            className="w-full bg-surface-800 rounded-lg px-3 py-2 text-sm border border-surface-600">
            <option value="">-- 选择 Agent --</option>
            {agents.map(a => <option key={a.id} value={a.id}>{a.avatar} {a.name}</option>)}
          </select>
        </div>

        {selectedAgent && (
          <>
            <div className="p-2 border-b border-surface-700">
              <button onClick={handleNewConv}
                className="w-full bg-primary-600 hover:bg-primary-700 py-2 rounded-lg text-sm font-medium transition-colors">
                + 新建对话
              </button>
            </div>
            <div className="flex-1 overflow-auto p-2 space-y-1">
              {convs.length === 0 ? (
                <p className="text-xs text-gray-500 text-center py-8">暂无对话</p>
              ) : (
                convs.map(c => (
                  <button key={c.id} onClick={() => setSelectedConv(c.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                      selectedConv === c.id ? "bg-primary-600/20 text-primary-300" : "text-gray-400 hover:bg-surface-800"
                    }`}>
                    <div className="truncate">{c.title}</div>
                    <div className="text-xs text-gray-500 mt-0.5">{new Date(c.updated_at).toLocaleDateString()}</div>
                  </button>
                ))
              )}
            </div>
          </>
        )}
      </div>

      {/* 右侧：聊天区 */}
      <div className="flex-1 flex flex-col">
        {!selectedAgent ? (
          <div className="flex-1 flex items-center justify-center text-gray-500">
            <div className="text-center">
              <div className="text-6xl mb-4">💬</div>
              <p className="text-lg">选择一个 Agent 开始聊天</p>
              <p className="text-sm mt-2">左侧下拉选择 AI 伙伴</p>
            </div>
          </div>
        ) : !selectedConv ? (
          <div className="flex-1 flex items-center justify-center text-gray-500">
            <div className="text-center">
              {currentAgent && <div className="text-6xl mb-4">{currentAgent.avatar}</div>}
              <p className="text-lg">和 {currentAgent?.name} 开始新对话</p>
              <p className="text-sm mt-2 text-gray-500">在下方输入框发送第一条消息</p>
            </div>
            {/* 底部输入 */}
            <div className="absolute bottom-0 left-64 right-0 p-4 border-t border-surface-700 bg-surface-900">
              <div className="max-w-3xl mx-auto flex gap-3">
                <textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={handleKeyDown}
                  rows={2} placeholder="输入消息..." disabled={sending}
                  className="flex-1 bg-surface-800 rounded-xl px-4 py-3 text-sm border border-surface-600 focus:border-primary-500 resize-none" />
                <button onClick={handleSend} disabled={sending || !input.trim()}
                  className="bg-primary-600 hover:bg-primary-700 disabled:opacity-40 disabled:cursor-not-allowed px-5 rounded-xl text-sm font-medium self-end h-10 transition-colors">
                  {sending ? "..." : "发送"}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* 消息列表 */}
            <div className="flex-1 overflow-auto p-4">
              <div className="max-w-3xl mx-auto space-y-4">
                {messages.length === 0 && (
                  <div className="text-center text-gray-500 py-8">开始对话吧</div>
                )}
                {messages.map((m) => (
                  <div key={m.id} className={`flex gap-3 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
                    <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm flex-shrink-0"
                      style={{ background: m.role === "assistant" ? (currentAgent?.color || "#6366f1") + "30" : "#6366f130" }}>
                      {m.role === "assistant" ? currentAgent?.avatar || "🤖" : "👤"}
                    </div>
                    <div className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
                      m.role === "user" ? "chat-bubble-user" : "chat-bubble-bot"
                    }`}>
                      {m.content}
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* 底部输入 */}
            <div className="p-4 border-t border-surface-700 bg-surface-900">
              <div className="max-w-3xl mx-auto flex gap-3">
                <textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={handleKeyDown}
                  rows={2} placeholder={`和 ${currentAgent?.name} 聊天...`} disabled={sending}
                  className="flex-1 bg-surface-800 rounded-xl px-4 py-3 text-sm border border-surface-600 focus:border-primary-500 resize-none" />
                <button onClick={handleSend} disabled={sending || !input.trim()}
                  className="bg-primary-600 hover:bg-primary-700 disabled:opacity-40 disabled:cursor-not-allowed px-5 rounded-xl text-sm font-medium self-end h-10 transition-colors">
                  {sending ? "..." : "发送"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
