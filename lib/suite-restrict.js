// 会话级套件的 deny 计算 —— 纯函数，零依赖。
//
// 为什么要单独一个文件：workspace-runtime.js 依赖 @deepseek-ai/dsh-atomic-write（只在 app.asar
// 里存在），仓库里直接 import 它会崩，于是「deny 算得对不对」这件事就没法离线断言。把这段
// 规则抽出来放在这里，测试可以零成本覆盖它，运行时代码只是调用方。
//
// 规则（与项目 exclude 的归属判定同口径）：某工具**唯一归属**某个 MCP 服务器、且该服务器不在
// 放行集合里 ⇒ deny。要求「唯一归属」是因为 serverName 本身可以含 `__`，裸前缀匹配会把
// `mcp__a__b__x` 同时算给 `a` 和 `a__b`，误伤别的服务器。

/**
 * @param {string[]} toolNames 全局已注册的工具名（非 MCP 工具也会传进来，靠前缀自然过滤）
 * @param {string[]} serverNames 全部 MCP 服务器名
 * @param {string[]} allowedServers 勾选套件里放行的服务器名
 * @returns {string[]} 需要 deny 的工具名（升序）
 */
export function computeSuiteDeny(toolNames, serverNames, allowedServers) {
  const allowed = new Set(Array.isArray(allowedServers) ? allowedServers : []);
  const names = [...new Set(Array.isArray(serverNames) ? serverNames : [])];
  const deny = [];
  for (const toolName of Array.isArray(toolNames) ? toolNames : []) {
    const owners = names.filter((name) => String(toolName).startsWith(`mcp__${name}__`));
    if (owners.length === 1 && !allowed.has(owners[0])) deny.push(String(toolName));
  }
  return deny.sort();
}
