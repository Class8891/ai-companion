import React, { useEffect, useState, useCallback } from "react";

interface Model {
  id: string; name: string; provider: string; api_base: string;
  api_key: string; model_name: string; max_tokens: number;
  temperature: number; is_active: number;
  connection_status?: string; connection_message?: string; last_tested?: string;
}

// 常用 API 提供商快捷模板
const PROVIDER_TEMPLATES: { name: string; api_base: string; model_name: string; hint: string }[] = [
  { name: "通义千问", api_base: "https://dashscope.aliyuncs.com/compatible-mode/v1", model_name: "qwen-plus", hint: "API Key 从阿里云 DashScope 获取" },
  { name: "DeepSeek", api_base: "https://api.deepseek.com/v1", model_name: "deepseek-chat", hint: "API Key 从 platform.deepseek.com 获取" },
  { name: "OpenAI", api_base: "https://api.openai.com/v1", model_name: "gpt-4o-mini", hint: "API Key 从 platform.openai.com 获取" },
  { name: "智谱 GLM", api_base: "https://open.bigmodel.cn/api/paas/v4", model_name: "glm-4-flash", hint: "API Key 从 open.bigmodel.cn 获取" },
  { name: "Moonshot", api_base: "https://api.moonshot.cn/v1", model_name: "moonshot-v1-8k", hint: "API Key 从 platform.moonshot.cn 获取" },
  { name: "硅基流动", api_base: "https://api.siliconflow.cn/v1", model_name: "deepseek-ai/DeepSeek-V3", hint: "API Key 从 siliconflow.cn 获取" },
];

// 错误码友好翻译
function friendlyError(err: string): string {
  if (err.includes("Failed to fetch") || err.includes("NetworkError") || err.includes("fetch")) {
    return "无法连接到服务器 — 请确认后端服务已启动（运行 bun run dev）";
  }
  if (err.includes("no such table")) {
    return `数据库表缺失（${err}）— 可能是数据库文件损坏，请删除 ai-companion/data/companion.db 后重启服务`;
  }
  if (err.includes("UNIQUE constraint") && err.includes("api_key")) {
    return "相同的 API Key 已存在，请检查是否重复添加";
  }
  if (err.includes("UNIQUE constraint")) {
    return "该配置已存在，请勿重复添加";
  }
  if (err.includes("SQLITE") || err.includes("database") || err.includes("Database")) {
    return `数据库错误: ${err}`;
  }
  if (err.includes("服务器内部错误")) {
    return `服务器内部错误 — ${err.replace("服务器内部错误: ", "")}`;
  }
  return err;
}

export default function Models() {
  const [models, setModels] = useState<Model[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Model | null>(null);

  // 提交状态
  const [submitting, setSubmitting] = useState(false);

  // 表单内嵌错误横幅（不自动消失，比 toast 更持久）
  const [formBanner, setFormBanner] = useState<{ type: "error" | "success"; title: string; detail: string } | null>(null);

  // 字段级校验错误: { fieldName: message }
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // 每个模型独立的测试状态
  const [testStates, setTestStates] = useState<Record<string, { status: string; message: string; detail?: any }>>({});

  // Toast 通知
  const [toast, setToast] = useState<{ type: "success" | "error"; msg: string } | null>(null);
  const showToast = (type: "success" | "error", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const [form, setForm] = useState({
    name: "", provider: "openai", api_base: "https://api.openai.com/v1",
    api_key: "", model_name: "gpt-3.5-turbo", max_tokens: 4096, temperature: 0.7,
  });

  const fetchModels = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/models");
      // 先读文本，避免 JSON 解析失败后丢失响应体
      const text = await res.text();

      if (!text || text.trim() === "") {
        throw new Error(
          `服务器返回了空白响应 (${res.status})\n\n` +
          "这通常是因为后端异常处理器本身崩溃了。\n" +
          "请重启后端服务（Ctrl+C 后重新运行 bun run dev），\n" +
          "并查看终端日志中的报错信息。"
        );
      }

      let data: any;
      try { data = JSON.parse(text); } catch {
        throw new Error(`服务器返回了非 JSON 数据 (${res.status}): ${text.slice(0, 200)}`);
      }

      if (!res.ok) {
        // 优先使用后端返回的 error 字段
        const errMsg = data.error || `服务器返回 ${res.status}: ${res.statusText}`;
        throw new Error(errMsg);
      }
      setModels(data.data || []);
    } catch (e: any) {
      setLoadError(friendlyError(e.message || String(e)));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchModels(); }, [fetchModels]);

  // ---------- 前端校验 ----------
  function validateForm(): Record<string, string> {
    const errors: Record<string, string> = {};
    if (!form.name.trim()) {
      errors.name = "请输入模型显示名称";
    }
    if (!form.api_base.trim()) {
      errors.api_base = "请输入 API 地址";
    } else if (!/^https?:\/\/.+/.test(form.api_base.trim())) {
      errors.api_base = "API 地址必须以 http:// 或 https:// 开头";
    }
    if (!form.api_key.trim()) {
      errors.api_key = "请输入 API Key";
    } else if (form.api_key.trim().length < 8) {
      errors.api_key = "API Key 似乎太短（至少需要 8 个字符）";
    }
    if (!form.model_name.trim()) {
      errors.model_name = "请输入模型名称（如 qwen-plus、deepseek-chat）";
    }
    return errors;
  }

  // ---------- 提交表单 ----------
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // 1. 清除旧的反馈
    setFieldErrors({});
    setFormBanner(null);

    // 2. 前端校验
    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormBanner({
        type: "error",
        title: `表单有 ${Object.keys(errors).length} 个字段填写不正确`,
        detail: "请检查下方红色标记的字段并修正后重试",
      });
      // 自动滚动到表单顶部
      document.getElementById("model-form")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    // 3. 发起请求
    setSubmitting(true);
    const url = editing ? `/api/models/${editing.id}` : "/api/models";
    const method = editing ? "PUT" : "POST";

    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      // 先读文本，再尝试解析 JSON
      const text = await res.text();
      let data: any;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`服务器返回了非 JSON 数据 (${res.status}): ${text.slice(0, 200)}`);
      }

      if (!res.ok || !data.success) {
        // 提取后端错误消息
        const errMsg = data.error || `请求失败 (HTTP ${res.status})`;
        setFormBanner({
          type: "error",
          title: editing ? "保存失败" : "添加失败",
          detail: friendlyError(errMsg),
        });
        setSubmitting(false);
        return;
      }

      // 4. 成功
      setFormBanner({
        type: "success",
        title: editing ? "模型已更新" : "模型已添加成功 🎉",
        detail: editing ? `${form.name} 的配置已保存` : `${form.name} 已添加到列表，建议点击"测试连接"验证 API 是否可用`,
      });
      showToast("success", editing ? "模型已更新" : "模型已添加");

      // 3 秒后自动收起表单
      setTimeout(() => {
        setShowForm(false);
        setEditing(null);
        setFormBanner(null);
        resetForm();
      }, 2500);

      fetchModels();
    } catch (e: any) {
      const msg = e.message || String(e);
      setFormBanner({
        type: "error",
        title: "请求异常",
        detail: friendlyError(msg),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setForm({ name: "", provider: "openai", api_base: "https://api.openai.com/v1", api_key: "", model_name: "gpt-3.5-turbo", max_tokens: 4096, temperature: 0.7 });
    setFieldErrors({});
    setFormBanner(null);
  };

  const handleEdit = (m: Model) => {
    setEditing(m);
    setForm({ name: m.name, provider: m.provider, api_base: m.api_base, api_key: m.api_key, model_name: m.model_name, max_tokens: m.max_tokens, temperature: m.temperature });
    setFieldErrors({});
    setFormBanner(null);
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("确定删除此模型？")) return;
    try {
      await fetch(`/api/models/${id}`, { method: "DELETE" });
      setTestStates(prev => { const next = { ...prev }; delete next[id]; return next; });
      showToast("success", "模型已删除");
      fetchModels();
    } catch (e: any) {
      showToast("error", `删除失败: ${friendlyError(e.message || String(e))}`);
    }
  };

  const handleTest = async (id: string) => {
    setTestStates(prev => ({ ...prev, [id]: { status: "testing", message: "⏳ 正在测试连接..." } }));

    try {
      const res = await fetch(`/api/models/${id}/test`, { method: "POST" });
      const data = await res.json();

      if (data.success) {
        setTestStates(prev => ({
          ...prev,
          [id]: { status: "ok", message: `✅ ${data.message}`, detail: data.detail }
        }));
        showToast("success", "连接成功！");
      } else {
        setTestStates(prev => ({
          ...prev,
          [id]: { status: "error", message: `❌ ${data.error}`, detail: data.detail }
        }));
        showToast("error", data.error?.slice(0, 80) || "连接失败");
      }
    } catch (e: any) {
      setTestStates(prev => ({
        ...prev,
        [id]: { status: "error", message: `❌ 网络异常: ${e.message}` }
      }));
      showToast("error", "网络请求异常");
    }

    fetchModels();
  };

  // 快速填入模板
  const applyTemplate = (t: typeof PROVIDER_TEMPLATES[0]) => {
    setForm({
      ...form,
      name: form.name || t.name,
      api_base: t.api_base,
      model_name: t.model_name,
    });
    // 清除被修改字段的错误
    setFieldErrors(prev => {
      const next = { ...prev };
      delete next.api_base;
      delete next.model_name;
      delete next.name;
      return next;
    });
  };

  // 合并后端持久化状态和前端测试状态
  const getModelStatus = (m: Model) => {
    const testState = testStates[m.id];
    if (testState && testState.status === "testing") return { status: "testing", message: testState.message, isTesting: true };
    if (testState && testState.status === "ok") return { status: "ok", message: testState.message, detail: testState.detail };
    if (testState && testState.status === "error") return { status: "error", message: testState.message, detail: testState.detail };
    if (m.connection_status === "ok") return { status: "ok", message: `✅ ${m.connection_message || "已连接"}` };
    if (m.connection_status === "error") return { status: "error", message: `❌ ${m.connection_message || "连接失败"}` };
    if (m.connection_status === "testing") return { status: "testing", message: "⏳ 测试中...", isTesting: true };
    return { status: "unknown", message: "未测试" };
  };

  const statusColors: Record<string, string> = {
    ok: "bg-green-400",
    error: "bg-red-400",
    testing: "bg-yellow-400 animate-pulse",
    unknown: "bg-gray-500",
  };

  const statusBgColors: Record<string, string> = {
    ok: "border-green-500/30 bg-green-500/5",
    error: "border-red-500/30 bg-red-500/5",
    testing: "border-yellow-500/30 bg-yellow-500/5",
    unknown: "",
  };

  // 清除单个字段错误（输入时）
  const clearFieldError = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors(prev => { const next = { ...prev }; delete next[field]; return next; });
    }
  };

  // 输入框 class 生成
  const inputClass = (field: string, base = "") => {
    const errBorder = fieldErrors[field] ? "border-red-500 focus:border-red-400" : "border-surface-600 focus:border-primary-500";
    return `w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border ${errBorder} ${base}`;
  };

  return (
    <div className="p-6 max-w-5xl mx-auto relative">
      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-xl text-sm font-medium animate-slide-up ${
          toast.type === "success" ? "bg-green-600 text-white" : "bg-red-600 text-white"
        }`}>
          {toast.msg}
        </div>
      )}

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">🧠 模型管理</h1>
        <button
          onClick={() => {
            if (showForm) { resetForm(); }
            setEditing(null);
            setShowForm(!showForm);
          }}
          className="bg-primary-600 hover:bg-primary-700 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          {showForm ? "取消" : "+ 添加模型"}
        </button>
      </div>

      {/* 添加/编辑表单 */}
      {showForm && (
        <form onSubmit={handleSubmit} id="model-form" className="bg-surface-800 rounded-xl p-6 mb-6 animate-slide-up space-y-4">
          <h2 className="font-semibold">{editing ? "编辑模型" : "添加新模型"}</h2>

          {/* ---- 表单级错误/成功横幅 ---- */}
          {formBanner && (
            <div className={`px-4 py-3 rounded-xl text-sm border ${
              formBanner.type === "error"
                ? "bg-red-500/10 border-red-500/30 text-red-300"
                : "bg-green-500/10 border-green-500/30 text-green-300"
            }`}>
              <div className="font-semibold flex items-center gap-1.5">
                {formBanner.type === "error" ? "⚠️" : "✅"} {formBanner.title}
              </div>
              <div className="text-xs mt-1 opacity-80">{formBanner.detail}</div>
              {formBanner.type === "error" && (
                <button
                  type="button"
                  onClick={() => setFormBanner(null)}
                  className="absolute top-3 right-3 text-gray-400 hover:text-gray-200"
                >✕</button>
              )}
            </div>
          )}

          {/* 快捷模板 */}
          {!editing && (
            <div>
              <label className="block text-sm text-gray-400 mb-2">🚀 快捷填入 API</label>
              <div className="flex flex-wrap gap-2">
                {PROVIDER_TEMPLATES.map((t) => (
                  <button key={t.name} type="button" onClick={() => applyTemplate(t)}
                    className="px-3 py-1.5 rounded-lg text-xs bg-surface-700 hover:bg-surface-600 border border-surface-600 text-gray-300 transition-colors">
                    {t.name}
                  </button>
                ))}
              </div>
              {PROVIDER_TEMPLATES.find(t => t.api_base === form.api_base) && (
                <p className="text-xs text-gray-500 mt-1">
                  💡 {PROVIDER_TEMPLATES.find(t => t.api_base === form.api_base)?.hint}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 显示名称 */}
            <div>
              <label className={`block text-sm mb-1 ${fieldErrors.name ? "text-red-400" : "text-gray-400"}`}>
                显示名称 <span className="text-red-400">*</span>
              </label>
              <input value={form.name} onChange={e => { setForm({ ...form, name: e.target.value }); clearFieldError("name"); }}
                className={inputClass("name")} placeholder="例如: 千问 Plus" />
              {fieldErrors.name && <p className="text-xs text-red-400 mt-1">⚠ {fieldErrors.name}</p>}
            </div>

            {/* API 地址 */}
            <div>
              <label className={`block text-sm mb-1 ${fieldErrors.api_base ? "text-red-400" : "text-gray-400"}`}>
                API 地址 <span className="text-red-400">*</span>
              </label>
              <input value={form.api_base} onChange={e => { setForm({ ...form, api_base: e.target.value }); clearFieldError("api_base"); }}
                className={inputClass("api_base", "font-mono")}
                placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1" />
              {fieldErrors.api_base ? (
                <p className="text-xs text-red-400 mt-1">⚠ {fieldErrors.api_base}</p>
              ) : (
                <p className="text-xs text-gray-500 mt-1">支持所有 OpenAI 兼容接口，会自动处理 /v1 拼接</p>
              )}
            </div>

            {/* API Key */}
            <div>
              <label className={`block text-sm mb-1 ${fieldErrors.api_key ? "text-red-400" : "text-gray-400"}`}>
                API Key <span className="text-red-400">*</span>
              </label>
              <input type="password" value={form.api_key} onChange={e => { setForm({ ...form, api_key: e.target.value }); clearFieldError("api_key"); }}
                className={inputClass("api_key", "font-mono")} placeholder="sk-..." />
              {fieldErrors.api_key && <p className="text-xs text-red-400 mt-1">⚠ {fieldErrors.api_key}</p>}
            </div>

            {/* 模型名称 */}
            <div>
              <label className={`block text-sm mb-1 ${fieldErrors.model_name ? "text-red-400" : "text-gray-400"}`}>
                模型名称 <span className="text-red-400">*</span>
              </label>
              <input value={form.model_name} onChange={e => { setForm({ ...form, model_name: e.target.value }); clearFieldError("model_name"); }}
                className={inputClass("model_name")} placeholder="qwen-plus / deepseek-chat / gpt-4o-mini" />
              {fieldErrors.model_name && <p className="text-xs text-red-400 mt-1">⚠ {fieldErrors.model_name}</p>}
            </div>

            {/* Max Tokens + Temperature */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">Max Tokens</label>
                <input type="number" value={form.max_tokens}
                  onChange={e => setForm({ ...form, max_tokens: parseInt(e.target.value) || 4096 })}
                  className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600 focus:border-primary-500" />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Temperature</label>
                <input type="number" step="0.1" min="0" max="2" value={form.temperature}
                  onChange={e => setForm({ ...form, temperature: parseFloat(e.target.value) || 0.7 })}
                  className="w-full bg-surface-700 rounded-lg px-3 py-2 text-sm border border-surface-600 focus:border-primary-500" />
              </div>
            </div>
          </div>

          {/* 提交按钮 */}
          <button
            type="submit"
            disabled={submitting}
            className="bg-primary-600 hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed px-6 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2"
          >
            {submitting ? (
              <>
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                {editing ? "保存中..." : "添加中..."}
              </>
            ) : (
              editing ? "💾 保存修改" : "✅ 添加模型"
            )}
          </button>
        </form>
      )}

      {/* 模型列表 */}
      {loadError ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6">
          <div className="flex items-start gap-3">
            <span className="text-2xl">⚠️</span>
            <div className="flex-1">
              <div className="text-red-400 font-semibold mb-2">模型列表加载失败</div>
              <p className="text-sm text-red-300/80 whitespace-pre-wrap break-all">{loadError}</p>
              <div className="mt-3 flex gap-2">
                <button onClick={fetchModels} className="bg-surface-700 hover:bg-surface-600 px-4 py-1.5 rounded-lg text-sm text-gray-300 transition-colors">
                  🔄 重试
                </button>
                <button onClick={() => {
                  navigator.clipboard.writeText(loadError);
                  showToast("success", "错误信息已复制到剪贴板");
                }} className="bg-surface-700 hover:bg-surface-600 px-3 py-1.5 rounded-lg text-xs text-gray-400 transition-colors">
                  📋 复制错误
                </button>
              </div>
            </div>
          </div>
          {loadError.includes("no such table") && (
            <div className="mt-3 pt-3 border-t border-red-500/20">
              <p className="text-xs text-gray-400">🔧 <strong>修复步骤：</strong></p>
              <ol className="text-xs text-gray-400 list-decimal list-inside mt-1 space-y-0.5">
                <li>停止后端服务 (Ctrl+C)</li>
                <li>删除 <code className="bg-surface-700 px-1 rounded">ai-companion/data/companion.db</code> 文件</li>
                <li>重新启动后端服务 — 数据库会自动重建</li>
              </ol>
            </div>
          )}
          {loadError.includes("无法连接到服务器") && (
            <div className="mt-3 pt-3 border-t border-red-500/20">
              <p className="text-xs text-gray-400">🔧 <strong>请确认：</strong></p>
              <ol className="text-xs text-gray-400 list-decimal list-inside mt-1 space-y-0.5">
                <li>后端服务是否已启动：<code className="bg-surface-700 px-1 rounded">cd ai-companion && bun run dev</code></li>
                <li>后端是否在 3000 端口运行</li>
                <li>前端 dev server 的代理配置是否正确</li>
              </ol>
            </div>
          )}
        </div>
      ) : loading ? (
        <div className="text-center py-12 text-gray-500 animate-pulse-soft">加载中...</div>
      ) : models.length === 0 ? (
        <div className="text-center py-12 bg-surface-800 rounded-xl">
          <div className="text-4xl mb-3">🧠</div>
          <p className="text-gray-400">还没有配置模型</p>
          <p className="text-sm text-gray-500 mt-1">点击「添加模型」，填入你的 API 信息开始使用</p>
        </div>
      ) : (
        <div className="space-y-3">
          {models.map((m) => {
            const st = getModelStatus(m);
            return (
              <div key={m.id} className={`bg-surface-800 rounded-xl p-4 border transition-colors ${statusBgColors[st.status] || "border-transparent"}`}>
                <div className="flex items-center gap-3">
                  {/* 连接状态指示灯 */}
                  <div className="relative group">
                    <div className={`w-3 h-3 rounded-full ${statusColors[st.status] || "bg-gray-500"}`} />
                    <div className="absolute left-6 top-1/2 -translate-y-1/2 hidden group-hover:block z-10 whitespace-nowrap">
                      <div className="bg-surface-950 text-xs text-gray-300 px-2 py-1 rounded shadow-lg border border-surface-600">
                        {st.status === "ok" ? "✅ 已连接" : st.status === "error" ? "❌ 连接失败" : st.status === "testing" ? "⏳ 测试中" : "⚪ 未测试"}
                      </div>
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{m.name}</span>
                      {st.status !== "unknown" && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                          st.status === "ok" ? "bg-green-500/20 text-green-400" :
                          st.status === "error" ? "bg-red-500/20 text-red-400" :
                          "bg-yellow-500/20 text-yellow-400"
                        }`}>
                          {st.status === "ok" ? "已连接" : st.status === "error" ? "失败" : "测试中"}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-400 truncate mt-0.5">
                      {m.api_base} · {m.model_name}
                    </div>
                    {m.last_tested && (
                      <div className="text-[10px] text-gray-500 mt-0.5">
                        上次测试: {new Date(m.last_tested + "Z").toLocaleString()}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button onClick={() => handleTest(m.id)} disabled={st.isTesting}
                      className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
                        st.status === "ok" ? "bg-green-600/20 text-green-400 hover:bg-green-600/30" :
                        st.status === "error" ? "bg-red-600/20 text-red-400 hover:bg-red-600/30" :
                        "bg-surface-700 hover:bg-surface-600 text-gray-300"
                      } disabled:opacity-50`}>
                      {st.isTesting ? "⏳ 测试中..." : st.status === "ok" ? "✅ 重测" : st.status === "error" ? "🔁 重试" : "🔍 测试连接"}
                    </button>
                    <button onClick={() => handleEdit(m)}
                      className="text-xs bg-surface-700 hover:bg-surface-600 px-3 py-1.5 rounded-lg text-gray-300">编辑</button>
                    <button onClick={() => handleDelete(m.id)}
                      className="text-xs bg-surface-700 hover:bg-surface-600 px-3 py-1.5 rounded-lg text-red-400">删除</button>
                  </div>
                </div>

                {/* 测试结果详情 */}
                {st.status !== "unknown" && st.message && (
                  <div className={`mt-2 text-xs p-2 rounded-lg ${
                    st.status === "ok" ? "bg-green-500/5 text-green-400" :
                    st.status === "error" ? "bg-red-500/5 text-red-400" :
                    "bg-yellow-500/5 text-yellow-400"
                  }`}>
                    {st.message}
                    {(st as any).detail?.elapsed_ms && (
                      <span className="text-gray-500 ml-2">
                        ({(st as any).detail.elapsed_ms}ms)
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 底部提示 */}
      <div className="mt-6 bg-surface-800 rounded-xl p-4 text-xs text-gray-500 space-y-1">
        <p>💡 <strong>提示：</strong></p>
        <ul className="list-disc list-inside space-y-0.5 ml-2">
          <li>千问填 <code className="bg-surface-700 px-1 rounded">https://dashscope.aliyuncs.com/compatible-mode/v1</code>（已含 /v1，系统不会重复拼接）</li>
          <li>DeepSeek 填 <code className="bg-surface-700 px-1 rounded">https://api.deepseek.com/v1</code></li>
          <li>每次「测试连接」的结果会自动保存，连接成功的模型会有绿色指示灯</li>
          <li>测试超过 15 秒无响应会报超时，请检查网络和 API 地址</li>
          <li>如添加失败，查看表单顶部的红色横幅获取具体错误原因</li>
        </ul>
      </div>
    </div>
  );
}
