/**
 * db.js —— 本地 SQLite 数据层（sql.js / SQLite WASM）
 * 三张表：materials / replacements / books。所有写操作参数化 SQL，写后立即导出到磁盘。
 */
const path = require('path');
const fs = require('fs');

let SQL = null, db = null, dbPath = null;

async function init(userDataPath) {
  fs.mkdirSync(userDataPath, { recursive: true });
  const distDir = path.join(__dirname, '..', '..', 'node_modules', 'sql.js', 'dist');
  const wasmBinary = fs.readFileSync(path.join(distDir, 'sql-wasm.wasm'));
  const initSqlJs = require('sql.js');
  SQL = await initSqlJs({ wasmBinary });
  dbPath = path.join(userDataPath, 'writing.db');
  db = fs.existsSync(dbPath) ? new SQL.Database(fs.readFileSync(dbPath)) : new SQL.Database();

  db.run(`CREATE TABLE IF NOT EXISTS materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL, category TEXT NOT NULL, tags TEXT DEFAULT '[]',
    content TEXT DEFAULT '', source TEXT DEFAULT '', created_at TEXT NOT NULL)`);
  db.run(`CREATE TABLE IF NOT EXISTS replacements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    original TEXT NOT NULL, style TEXT NOT NULL, result TEXT NOT NULL,
    note TEXT DEFAULT '', created_at TEXT NOT NULL)`);
  db.run(`CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL, author TEXT DEFAULT '', genre TEXT DEFAULT '',
    writing_ideas TEXT DEFAULT '[]', worldview TEXT DEFAULT '',
    arcs TEXT DEFAULT '[]', theme TEXT DEFAULT '', mindmap TEXT DEFAULT '{}',
    characters TEXT DEFAULT '[]',
    created_at TEXT NOT NULL)`);
  // 兼容旧库：books 表没有 characters 列就补上
  try {
    const info = db.exec('PRAGMA table_info(books)');
    const cols = info.length ? info[0].values.map((v) => v[1]) : [];
    if (!cols.includes('characters')) db.run("ALTER TABLE books ADD COLUMN characters TEXT DEFAULT '[]'");
    if (!cols.includes('qa')) db.run("ALTER TABLE books ADD COLUMN qa TEXT DEFAULT '[]'");
  } catch (e) {}
  save();
  return { dbPath };
}

function save() {
  if (!db || !dbPath) return;
  fs.writeFileSync(dbPath, Buffer.from(db.export()));
}
function now() { return new Date().toISOString(); }
function rows(stmt) { const o = []; while (stmt.step()) o.push(stmt.getAsObject()); stmt.free(); return o; }

// ---- materials ----
function listMaterials(category, keyword) {
  let sql = 'SELECT * FROM materials WHERE 1=1';
  const args = [];
  if (category && category !== '全部') { sql += ' AND category = ?'; args.push(category); }
  if (keyword && keyword.trim()) {
    const kw = `%${keyword.trim()}%`;
    sql += ' AND (title LIKE ? OR content LIKE ? OR tags LIKE ? OR source LIKE ?)';
    args.push(kw, kw, kw, kw);
  }
  sql += ' ORDER BY created_at DESC';
  const stmt = db.prepare(sql); stmt.bind(args);
  return rows(stmt);
}
function createMaterial({ title, category, tags, content, source }) {
  const t = now();
  db.run('INSERT INTO materials (title,category,tags,content,source,created_at) VALUES (?,?,?,?,?,?)',
    [title, category || '其他', JSON.stringify(Array.isArray(tags) ? tags : []), content || '', source || '', t]);
  const id = db.exec('SELECT last_insert_rowid() AS id')[0].values[0][0]; // export 前读取
  save(); return { id };
}
function updateMaterial(id, p) {
  db.run('UPDATE materials SET title=?,category=?,tags=?,content=?,source=? WHERE id=?',
    [p.title, p.category, JSON.stringify(Array.isArray(p.tags) ? p.tags : []), p.content || '', p.source || '', id]);
  save(); return { id };
}
function deleteMaterial(id) { db.run('DELETE FROM materials WHERE id=?', [id]); save(); return { id }; }
function materialCategories() {
  return rows(db.prepare('SELECT category, COUNT(*) AS n FROM materials GROUP BY category ORDER BY n DESC'));
}

// ---- replacements ----
function listReplacements() { return rows(db.prepare('SELECT * FROM replacements ORDER BY created_at DESC')); }
function saveReplacement({ original, style, result, note }) {
  db.run('INSERT INTO replacements (original,style,result,note,created_at) VALUES (?,?,?,?,?)',
    [original, style, result, note || '', now()]);
  const id = db.exec('SELECT last_insert_rowid() AS id')[0].values[0][0];
  save(); return { id };
}
function deleteReplacement(id) { db.run('DELETE FROM replacements WHERE id=?', [id]); save(); return { id }; }

// ---- books ----
function listBooks() { return rows(db.prepare('SELECT id,title,author,genre,theme,created_at FROM books ORDER BY created_at DESC')); }
function getBook(id) { const s = db.prepare('SELECT * FROM books WHERE id=?'); s.bind([id]); return rows(s)[0] || null; }
function saveBook(p) {
  db.run(`INSERT INTO books (title,author,genre,writing_ideas,worldview,arcs,theme,mindmap,characters,qa,created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [p.title, p.author || '', p.genre || '', JSON.stringify(p.writingIdeas || []), p.worldview || '',
     JSON.stringify(p.arcs || []), p.theme || '', JSON.stringify(p.mindmap || {}),
     JSON.stringify(p.characters || []), JSON.stringify(p.coreQA || p.qa || []), now()]);
  const id = db.exec('SELECT last_insert_rowid() AS id')[0].values[0][0];
  save(); return { id };
}
function deleteBook(id) { db.run('DELETE FROM books WHERE id=?', [id]); save(); return { id }; }

function countAll() {
  return {
    materials: rows(db.prepare('SELECT COUNT(*) n FROM materials'))[0].n,
    replacements: rows(db.prepare('SELECT COUNT(*) n FROM replacements'))[0].n,
    books: rows(db.prepare('SELECT COUNT(*) n FROM books'))[0].n,
  };
}

module.exports = {
  init, save,
  listMaterials, createMaterial, updateMaterial, deleteMaterial, materialCategories,
  listReplacements, saveReplacement, deleteReplacement,
  listBooks, getBook, saveBook, deleteBook, countAll,
};
