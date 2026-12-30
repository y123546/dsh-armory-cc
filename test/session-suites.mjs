// 会话级套件：数据层的离线断言。
//
//   1. session-suites.js：会话 → 套件集合的读写、上限、损坏回落；
//
// 语义提醒：勾选套件是**纯加法**（只启用套件成员，绝不禁用/屏蔽别的 MCP），所以这里不测任何
// deny 清单——曾经的 suite-restrict.js 已删除。
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rm } from "node:fs/promises";

import {
  clearSessionSuites,
  getSessionSuiteIds,
  readSessionSuites,
  sessionSuitesPath,
  setSessionSuites,
  setSessionSuiteWithRestore,
} from "../lib/session-suites.js";

let failures = 0;
const ok = (label, pass, extra) => {
  if (pass) {
    console.log(`PASS  ${label}${extra === undefined ? "" : `  ${extra}`}`);
  } else {
    failures += 1;
    console.log(`FAIL  ${label}${extra === undefined ? "" : `  ${extra}`}`);
  }
};
const section = (name) => console.log(`\n── ${name} ──`);

// ── 1. 数据层 ────────────────────────────────────────────────────────────
section("1. session-suites 数据层");
{
  const root = await mkdtemp(join(tmpdir(), "armory-session-suites-"));

  ok("文件缺失时读出空对象（永不抛错）", Object.keys(await readSessionSuites({ rootDir: root })).length === 0);
  ok("没记录时取某个会话的套件 = 空数组", (await getSessionSuiteIds("s1", { rootDir: root })).length === 0);

  await setSessionSuites("s1", ["a", "b", "a", ""], { rootDir: root });
  ok("重复项与空串被去掉", JSON.stringify(await getSessionSuiteIds("s1", { rootDir: root })) === '["a","b"]');

  await setSessionSuites("s2", ["c"], { rootDir: root });
  ok("另一个会话互不影响", JSON.stringify(await getSessionSuiteIds("s2", { rootDir: root })) === '["c"]');

  await setSessionSuites("s1", [], { rootDir: root });
  ok("传空数组 = 清除该会话", (await getSessionSuiteIds("s1", { rootDir: root })).length === 0);
  ok("清除一个会话不动另一个", JSON.stringify(await getSessionSuiteIds("s2", { rootDir: root })) === '["c"]');

  await setSessionSuiteWithRestore("s3", ["x"], ["unknown-a", "unknown-a", "unknown-b"], { rootDir: root });
  const entry = (await readSessionSuites({ rootDir: root })).s3;
  ok("restoreMcps 落盘并去重", JSON.stringify(entry.restoreMcps) === '["unknown-a","unknown-b"]', JSON.stringify(entry.restoreMcps));

  await clearSessionSuites("s3", { rootDir: root });
  ok("clearSessionSuites 删掉该会话", (await readSessionSuites({ rootDir: root })).s3 === undefined);

  // 损坏文件：内容不是 JSON 对象时回落空，不炸调用方
  await writeFile(sessionSuitesPath({ rootDir: root }), "not json at all", "utf8");
  ok("文件损坏时读出空对象", Object.keys(await readSessionSuites({ rootDir: root })).length === 0);

  // 畸形条目：suiteIds 不是数组 → 归一成 []
  await writeFile(sessionSuitesPath({ rootDir: root }), JSON.stringify({ s9: { suiteIds: "nope" } }), "utf8");
  ok("suiteIds 非数组时归一成空数组", JSON.stringify(await getSessionSuiteIds("s9", { rootDir: root })) === "[]");

  // 上限：201 个会话只留 200（最旧被淘汰）
  for (let i = 0; i < 201; i += 1) {
    await setSessionSuites(`bulk-${i}`, ["id"], { rootDir: root });
  }
  const bulk = await readSessionSuites({ rootDir: root });
  ok("会话数上限 200", Object.keys(bulk).length === 200, `${Object.keys(bulk).length} 个`);
  ok("最旧的那个被淘汰", bulk["bulk-0"] === undefined);
  ok("最新的还在", bulk["bulk-200"] !== undefined);

  // 落盘形状：能被人读，不是压缩过的
  const raw = await readFile(sessionSuitesPath({ rootDir: root }), "utf8");
  ok("落盘是带缩进的 JSON", raw.includes("\n  \""), raw.slice(0, 24).replace(/\n/g, "\\n"));

  await rm(root, { recursive: true, force: true });
}

console.log(`\n${failures === 0 ? "SESSION-SUITES PASS" : `${failures} CHECK(S) FAILED`}`);
process.exitCode = failures === 0 ? 0 : 1;
