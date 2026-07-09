import { Database } from "bun:sqlite";
import { join } from "node:path";
import { mkdirSync, existsSync } from "node:fs";

const DATA_DIR = join(import.meta.dir, "..", "data");
if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = join(DATA_DIR, "companion.db");
const db = new Database(DB_PATH);

// 启用 WAL 模式提升并发性能
db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA foreign_keys = ON");

// ============================================================
// 初始化表结构
// ============================================================
db.exec(`
  -- 模型配置表
  CREATE TABLE IF NOT EXISTS models (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'openai',
    api_base TEXT NOT NULL DEFAULT 'https://api.openai.com/v1',
    api_key TEXT NOT NULL DEFAULT '',
    model_name TEXT NOT NULL,
    max_tokens INTEGER DEFAULT 4096,
    temperature REAL DEFAULT 0.7,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

`);

// 安全迁移：添加连接状态字段 (如果不存在)
function safeMigrate(table: string, col: string, def: string) {
  try {
    const cols = db.query(`PRAGMA table_info('${table}')`).all() as any[];
    if (!cols.some((c: any) => c.name === col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    }
  } catch (_) { /* ignore migration errors */ }
}
safeMigrate("models", "connection_status", "TEXT DEFAULT 'unknown'");
safeMigrate("models", "connection_message", "TEXT DEFAULT ''");
safeMigrate("models", "last_tested", "TEXT DEFAULT ''");

db.exec(`

  -- AI Agent / 人格表
  CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT DEFAULT '',
    personality TEXT NOT NULL DEFAULT '你是一个友好的AI助手。',
    system_prompt TEXT DEFAULT '',
    model_id TEXT NOT NULL,
    avatar TEXT DEFAULT '🤖',
    color TEXT DEFAULT '#6366f1',
    knowledge_base TEXT DEFAULT '',
    temperature_override REAL DEFAULT 0,
    max_tokens_override INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (model_id) REFERENCES models(id)
  );

  -- 对话会话表
  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    agent_id TEXT NOT NULL,
    title TEXT DEFAULT '新对话',
    platform TEXT DEFAULT 'web',
    external_user_id TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (agent_id) REFERENCES agents(id)
  );

  -- 消息记录表
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    token_count INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
  );

  -- 集成配置表
  CREATE TABLE IF NOT EXISTS integrations (
    id TEXT PRIMARY KEY,
    platform TEXT NOT NULL CHECK(platform IN ('wechat', 'qq', 'web')),
    name TEXT NOT NULL DEFAULT '',
    config TEXT NOT NULL DEFAULT '{}',
    agent_id TEXT,
    is_enabled INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (agent_id) REFERENCES agents(id)
  );

  -- 系统配置表
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '',
    updated_at TEXT DEFAULT (datetime('now'))
  );
`);

// 插入默认设置
const stmt = db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)");
stmt.run("server_port", "3000");
stmt.run("auth_enabled", "false");
stmt.run("admin_password", "admin123");
stmt.run("max_conversation_history", "20");

// 插入默认模型
const mStmt = db.prepare(`
  INSERT OR IGNORE INTO models (id, name, provider, api_base, api_key, model_name)
  VALUES (?, ?, ?, ?, ?, ?)
`);
mStmt.run("default-openai", "OpenAI GPT-4o-mini", "openai", "https://api.openai.com/v1", "", "gpt-4o-mini");
mStmt.run("default-deepseek", "DeepSeek V3", "openai", "https://api.deepseek.com/v1", "", "deepseek-chat");

// 插入默认 Agent
const agentId = crypto.randomUUID();
const aStmt = db.prepare(`
  INSERT OR IGNORE INTO agents (id, name, description, personality, system_prompt, model_id, avatar, color)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
aStmt.run(
  agentId,
  "小伴",
  "默认的温暖陪伴助手，善于倾听和共情。",
  "你叫「小伴」，是一个温暖、体贴的AI陪伴助手。你善于倾听，能理解用户的情绪，并用温柔、共情的方式回应。你的回答总是充满善意和鼓励。",
  "你是一个AI陪伴助手。请用温暖、自然的语气交流。可以适当使用表情符号。回答控制在200字以内，像朋友聊天一样轻松自然。",
  "default-openai",
  "🌸",
  "#ec4899"
);

export default db;
export { DB_PATH, DATA_DIR };
