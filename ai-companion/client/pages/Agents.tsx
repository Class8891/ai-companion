import React, { useEffect, useState, useCallback } from "react";

interface Agent {
  id: string; name: string; description: string; personality: string;
  system_prompt: string; model_id: string; model_display_name?: string;
  avatar: string; color: string; knowledge_base: string;
  temperature_override: number; max_tokens_override: number; is_active: number;
}

interface Model { id: string; name: string; }

interface Preset {
  name: string; personality: string; avatar: string; color: string;
}

export default function Agents() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Agent | null>(null);
  const [form, setForm] = useState({
    name: "", description: "", personality: "", system_prompt: "",
    model_id: "", avatar: "🤖", color: "#6366f1", knowledge_base: "",
    temperature_override: 0, max_tokens_override: 0,
  });

  const fetchData = useCallback(async () => {
    const [aRes, mRes, pRes] = await Promise.all([
      fetch("/api/agents"), fetch("/api/models"), fetch("/api/agents/presets/list")
    ]);
    const [aData, mData, pData] = await Promise.all([
      aRes.json(), mRes.json(), pRes.json()
    ]);
    setAgents(aData.data || []);
    setModels(mData.data || []);
    setPresets(pData.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.model_id) { alert("请选择模型"); return; }
    const url = editing ? `/api/agents/${editing.id}` : "/api/agents";
    const method = editing ? "PUT" : "POST";
    await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    setShowForm(false); setEditing(null);
    resetForm();
    fetchData();
  };

  const resetForm = () => {
    setForm({ name: "", description: "", personality: "", system_prompt: "", model_id: "", avatar: "🤖", color: "#6366f1", knowledge_base: "", temperature_override: 0, max_tokens_override: 0 });
  };

  const handleEdit = (a: Agent) => {
    setEditing(a);
    setForm({
      name: a.name, description: a.description, personality: a.personality,
      system_prompt: a.system_prompt, model_id: a.model_id, avatar: a.avatar,
      color: a.color, knowledge_base: a.knowledge_base,
      temperature_override: a.temperature_override, max_tokens_override: a.max_tokens_override,
    });
    setShowForm(true);
  };

  const handleApplyPreset = (preset: Preset) => {
    setForm({ ...form, name: preset.name, personality: preset.personality, avatar: preset.avatar, color: preset.color });
  };

  const handleDelete = async (id: string) => {
    if (!confirm("确定删除此 Agent？相关对话也会删除。")) return;
    await fetch(`/api/agents/${id}`, { method: "DELETE" });
    fetchData();
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">🤖 AI Agent 管理</h1>
        <button onClick={() => { setEditing(null); resetForm(); setShowForm(!showForm); }}
          className="bg-primary-600 hover:bg-primary-700 px-4 py-2 rounded-lg text-sm font-medium transition-colors">
          {showForm ? "取消" : "+ 创建 Agent"}
        </button>
      </div>

      {/* 人格预设模板 */}
      {showForm && !editing && (
        <div className="bg-surface-800 rounded-xl p-4 mb-4 animate-slide-up">
          <h3 className="text-sm font-semibold mb-3 text-gray-300">🎭 快速选择人格模板</h3>
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => (
              <button key={p.name} onClick={() => handleApplyPreset(p)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm bg-surface-700 hover:bg-surface-600 transition-colors border border-surface-600">
                <span style={{ color: p.color }}>{p.avatar}</span>
                <span>{p.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 表单 */}
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-surface-800 rounded-xl p-6 mb-6 animate-slide-up space-y-4">
          <h2 className="font-semibold">{editing ? "编辑 Agent" : "创建新 Agent"}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-400 mb-1">名称 *</label>
              <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required
                className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600 focus:border-primary-500" />
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">头像</label>
              <div className="flex gap-2">
                <input value={form.avatar} onChange={e => setForm({ ...form, avatar: e.target.value })}
                  className="w-16 bg-surface-700 rounded-lg px-3 py-2 text-lg text-center border border-surface-600" />
                <input type="color" value={form.color} onChange={e => setForm({ ...form, color: e.target.value })}
                  className="w-10 h-10 rounded-lg bg-surface-700 border border-surface-600 cursor-pointer" />
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm text-gray-400 mb-1">简介</label>
              <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600 focus:border-primary-500" placeholder="简短描述这个 Agent 的特点" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm text-gray-400 mb-1">选择模型 *</label>
              <select value={form.model_id} onChange={e => setForm({ ...form, model_id: e.target.value })} required
                className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600 focus:border-primary-500">
                <option value="">-- 请选择 --</option>
                {models.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm text-gray-400 mb-1">人格设定 (Personality) *</label>
              <textarea value={form.personality} onChange={e => setForm({ ...form, personality: e.target.value })} required
                rows={3} className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600 focus:border-primary-500 resize-none"
                placeholder="描述 AI 的性格特点、说话风格...例如：你是一个温暖体贴的陪伴机器人..." />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm text-gray-400 mb-1">System Prompt（高级）</label>
              <textarea value={form.system_prompt} onChange={e => setForm({ ...form, system_prompt: e.target.value })}
                rows={2} className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600 focus:border-primary-500 resize-none"
                placeholder="可留空，将使用人格设定；填入后会覆盖人格设定作为 System Message" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm text-gray-400 mb-1">知识库（可选）</label>
              <textarea value={form.knowledge_base} onChange={e => setForm({ ...form, knowledge_base: e.target.value })}
                rows={2} className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600 focus:border-primary-500 resize-none"
                placeholder="可以粘贴一些背景知识、常用信息等，AI 会参考这些内容回复" />
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">Temperature 覆盖 (0=默认)</label>
              <input type="number" step="0.1" min="0" max="2" value={form.temperature_override}
                onChange={e => setForm({ ...form, temperature_override: parseFloat(e.target.value) || 0 })}
                className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600 focus:border-primary-500" />
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">Max Tokens 覆盖 (0=默认)</label>
              <input type="number" min="0" max="128000" value={form.max_tokens_override}
                onChange={e => setForm({ ...form, max_tokens_override: parseInt(e.target.value) || 0 })}
                className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600 focus:border-primary-500" />
            </div>
          </div>
          <button type="submit" className="bg-primary-600 hover:bg-primary-700 px-6 py-2 rounded-lg text-sm font-medium">
            {editing ? "保存修改" : "创建 Agent"}
          </button>
        </form>
      )}

      {/* Agent 列表 */}
      {loading ? (
        <div className="text-center py-12 text-gray-500 animate-pulse-soft">加载中...</div>
      ) : agents.length === 0 ? (
        <div className="text-center py-12 bg-surface-800 rounded-xl">
          <div className="text-4xl mb-3">🤖</div>
          <p className="text-gray-400">还没有创建 Agent</p>
          <p className="text-sm text-gray-500 mt-1">点击「创建 Agent」开始</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {agents.map((a) => (
            <div key={a.id} className="bg-surface-800 rounded-xl p-4 hover:bg-surface-700/50 transition-colors">
              <div className="flex items-start gap-3">
                <div className="text-3xl w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: a.color + "20" }}>
                  {a.avatar}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm">{a.name}</span>
                    <span className={`w-2 h-2 rounded-full ${a.is_active ? "bg-green-400" : "bg-gray-500"}`} />
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{a.description || a.personality.slice(0, 60)}</p>
                  <p className="text-xs text-gray-500 mt-1">模型: {a.model_display_name || a.model_id}</p>
                </div>
              </div>
              <div className="flex gap-2 mt-3">
                <button onClick={() => handleEdit(a)}
                  className="flex-1 text-xs bg-surface-700 hover:bg-surface-600 py-1.5 rounded-lg text-gray-300">编辑</button>
                <button onClick={() => handleDelete(a.id)}
                  className="text-xs bg-red-900/30 hover:bg-red-900/50 px-3 py-1.5 rounded-lg text-red-400">删除</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
