// DSH 的两个「用户级根目录」解析，与宿主 @deepseek-ai/dsh-home-paths 同口径：
//   显式传入 > 环境变量（DSH_AGENTS_HOME / DSH_HOME）> 家目录默认。
//
// 为什么必须跟着环境变量走：宿主把用户级 skill 拆成两个发现源——`user-agents`
// （共享 agent 配置根，默认 ~/.agents，可用 DSH_AGENTS_HOME 改）和 `user-dsh`
// （Harness 家目录，默认 ~/.dsh，可用 DSH_HOME 改）。本仓库以前把 `~/.agents/skills`
// 和 `~/.dsh/skills` 写死，一旦用户把 DSH_HOME 挪到别的盘（本机就是 F:\dsh-home），
// 面板看到的用户级技能根全是错的：装下去的地方和宿主真正扫的地方对不上。
//
// 测试语义保持不变：调用方显式传了 home 时一律以它为准，不去读环境变量——
// 否则跑测试的机器上有 DSH_HOME 就会把临时目录顶掉。
import { homedir } from "node:os";
import { join } from "node:path";

function fromEnv(env, name) {
  return String((env && env[name]) || "").trim();
}

/** 共享 agent 配置根（宿主 AGENTS_HOME）：默认 ~/.agents。 */
export function agentsHome(options = {}) {
  const home = options.home;
  const env = options.env || process.env;
  if (home === undefined) {
    const raw = fromEnv(env, "DSH_AGENTS_HOME");
    if (raw) return raw;
  }
  return join(home || homedir(), ".agents");
}

/** Harness 家目录（宿主 DSH_HOME）：默认 ~/.dsh。 */
export function harnessHome(options = {}) {
  const home = options.home;
  const env = options.env || process.env;
  if (home === undefined) {
    const raw = fromEnv(env, "DSH_HOME");
    if (raw) return raw;
  }
  return join(home || homedir(), ".dsh");
}

/** user-agents 技能根：<agentsHome>/skills。 */
export function agentsSkillsDir(options = {}) {
  return join(agentsHome(options), "skills");
}

/** user-dsh 技能根：<DSH_HOME>/skills。 */
export function dshSkillsDir(options = {}) {
  return join(harnessHome(options), "skills");
}

/** 两个用户级技能根去重后的列表（DSH_AGENTS_HOME 指到 DSH_HOME 时两者会重合）。 */
export function userSkillRoots(options = {}) {
  const roots = [];
  for (const dir of [agentsSkillsDir(options), dshSkillsDir(options)]) {
    if (!roots.includes(dir)) roots.push(dir);
  }
  return roots;
}
