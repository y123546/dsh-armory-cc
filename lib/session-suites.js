// 会话级套件映射 —— ~/.dsh/armory/session-suites.json
//
// 结构：{ [sessionId]: { suiteIds: string[], updatedAt: number } }
// 语义：某个会话激活了哪些套件。激活 = 该套件的 MCP 工具对该会话可见、
//       技能对该会话可调用。未激活的会话不受影响。
//
// 与 active-suite.json 的区别：active-suite 是「全局当前生效的一个套件」（旧语义），
// session-suites 是「每个会话各自激活的套件集合」（新语义，对齐能力中心的 sessionOverrides）。
//
// 纯数据层：零网络、零宿主依赖。存储根目录可注入（options.rootDir / 环境变量
// DSH_ARMORY_HOME），测试用 mkdtemp 隔离。

import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { harnessHome } from "./dsh-roots.js";

function armoryRoot(options = {}) {
  return options.rootDir || process.env.DSH_ARMORY_HOME || join(harnessHome(), "armory");
}

export function sessionSuitesPath(options = {}) {
  return join(armoryRoot(options), "session-suites.json");
}

async function writeAtomic(path, doc) {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.${Date.now()}.tmp`;
  try {
    await writeFile(tmp, JSON.stringify(doc, null, 2));
    await rename(tmp, path);
  } catch (error) {
    await rm(tmp, { force: true }).catch(() => {});
    throw error;
  }
}

/** 读全部会话-套件映射；文件缺失/损坏一律返回 {}（永不抛错）。 */
export async function readSessionSuites(options = {}) {
  try {
    const doc = JSON.parse(await readFile(sessionSuitesPath(options), "utf8"));
    if (!doc || typeof doc !== "object" || Array.isArray(doc)) return {};
    // 归一：只留合法形状
    const result = {};
    for (const [sessionId, entry] of Object.entries(doc)) {
      const sid = String(sessionId || "").trim();
      if (!sid) continue;
      const suiteIds = Array.isArray(entry?.suiteIds)
        ? [...new Set(entry.suiteIds.map((v) => String(v || "").trim()).filter(Boolean))]
        : [];
      result[sid] = {
        suiteIds,
        restoreMcps: Array.isArray(entry?.restoreMcps)
          ? [...new Set(entry.restoreMcps.map((v) => String(v || "").trim()).filter(Boolean))]
          : [],
        updatedAt: typeof entry?.updatedAt === "number" ? entry.updatedAt : 0,
      };
    }
    return result;
  } catch {
    return {};
  }
}

/** 写某个会话的套件列表（覆盖式）。suiteIds 为空数组 = 清除该会话的激活。 */
export async function setSessionSuites(sessionId, suiteIds, options = {}) {
  if (!sessionId || typeof sessionId !== "string") throw new Error("缺少 sessionId");
  const sid = sessionId.trim();
  if (!sid) throw new Error("sessionId 不能为空");
  const ids = Array.isArray(suiteIds)
    ? [...new Set(suiteIds.map((v) => String(v || "").trim()).filter(Boolean))]
    : [];
  const all = await readSessionSuites(options);
  if (ids.length === 0) {
    delete all[sid];
  } else {
    all[sid] = { suiteIds: ids, updatedAt: Date.now() };
  }
  // 上限 200 个会话（对齐能力中心），超出的删最旧的
  const keys = Object.keys(all);
  if (keys.length > 200) {
    keys.sort((a, b) => (all[a]?.updatedAt || 0) - (all[b]?.updatedAt || 0));
    for (const oldKey of keys.slice(0, keys.length - 200)) delete all[oldKey];
  }
  await writeAtomic(sessionSuitesPath(options), all);
  return all[sid] || null;
}

/** 读某个会话当前激活的套件 ID 列表。 */
export async function getSessionSuiteIds(sessionId, options = {}) {
  if (!sessionId) return [];
  const all = await readSessionSuites(options);
  return all[String(sessionId).trim()]?.suiteIds || [];
}

/** 读某个会话的完整条目（含 restoreMcps）。 */
export async function getSessionSuiteEntry(sessionId, options = {}) {
  if (!sessionId) return null;
  const all = await readSessionSuites(options);
  return all[String(sessionId).trim()] || null;
}

/** 写某个会话的套件映射 + restoreMcps（宿主应用/释放后回写，供下次释放用）。 */
export async function setSessionSuiteWithRestore(sessionId, suiteIds, restoreMcps, options = {}) {
  if (!sessionId || typeof sessionId !== "string") throw new Error("缺少 sessionId");
  const sid = sessionId.trim();
  if (!sid) throw new Error("sessionId 不能为空");
  const ids = Array.isArray(suiteIds)
    ? [...new Set(suiteIds.map((v) => String(v || "").trim()).filter(Boolean))]
    : [];
  const restores = Array.isArray(restoreMcps)
    ? [...new Set(restoreMcps.map((v) => String(v || "").trim()).filter(Boolean))]
    : [];
  const all = await readSessionSuites(options);
  if (ids.length === 0) {
    delete all[sid];
  } else {
    all[sid] = { suiteIds: ids, restoreMcps: restores, updatedAt: Date.now() };
  }
  const keys = Object.keys(all);
  if (keys.length > 200) {
    keys.sort((a, b) => (all[a]?.updatedAt || 0) - (all[b]?.updatedAt || 0));
    for (const oldKey of keys.slice(0, keys.length - 200)) delete all[oldKey];
  }
  await writeAtomic(sessionSuitesPath(options), all);
  return all[sid] || null;
}

/** 清除某个会话的套件映射。 */
export async function clearSessionSuites(sessionId, options = {}) {
  const sid = String(sessionId || "").trim();
  if (!sid) return;
  const all = await readSessionSuites(options);
  if (all[sid]) {
    delete all[sid];
    await writeAtomic(sessionSuitesPath(options), all);
  }
}
