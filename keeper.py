#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
洛雪音乐源 · 自愈式订阅与定制入口源生成器

工作流程：
  1. 从多个社区清单/自定义列表发现候选音源脚本
  2. 为每个 GitHub 源展开多条加速线路并择优探测
  3. 校验脚本是否符合 LX Music 自定义源规范
  4. 抽取脚本内真实 API 域名做存活性探测（DNS / TCP）
  5. 结合历史连续失败次数、版本新鲜度、延迟评分排序
  6. 生成 sources.json（订阅清单）、custom-source.js（定制容错入口源）、
     status.json / status.html（健康报告）

仅做公开脚本地址整理与可用性检测，不托管、不提供任何音频内容。
"""

from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import html
import json
import os
import re
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent
CONFIG_PATH = BASE_DIR / "config.json"
STATE_PATH = BASE_DIR / "status.json"
RAW_GH_RE = re.compile(
    r"^https://raw\.githubusercontent\.com/([^/]+)/([^/]+)/([^/]+)/(.+)$"
)
URL_IN_TEXT_RE = re.compile(r"https?://[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%-]+")
HEADER_TAG_RE = re.compile(r"@([A-Za-z_]+)\s+(.+?)\s*$")

UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
)


def now_iso() -> str:
    return dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).isoformat(timespec="seconds")


def now_ms() -> int:
    return int(time.time() * 1000)


def log(msg: str, quiet: bool = False) -> None:
    if not quiet:
        print(f"[{dt.datetime.now().strftime('%H:%M:%S')}] {msg}", flush=True)


def atomic_write(path: Path, content: str) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(content, encoding="utf-8")
    os.replace(tmp, path)


# ---------------------------------------------------------------- HTTP 探测

def http_get(url: str, timeout: float = 8.0) -> Tuple[bool, str, int, str]:
    """返回 (成功, 响应文本, 耗时ms, 错误信息)"""
    start = time.perf_counter()
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = resp.read(2 * 1024 * 1024)
            elapsed = int((time.perf_counter() - start) * 1000)
            return True, data.decode("utf-8", errors="replace"), elapsed, ""
    except urllib.error.HTTPError as e:
        return False, "", int((time.perf_counter() - start) * 1000), f"http_{e.code}"
    except urllib.error.URLError as e:
        return False, "", int((time.perf_counter() - start) * 1000), f"urlerr:{str(e.reason)[:60]}"
    except Exception as e:  # noqa: BLE001
        return False, "", int((time.perf_counter() - start) * 1000), f"err:{type(e).__name__}"


def expand_mirrors(raw_url: str, cfg: Dict[str, Any]) -> List[Tuple[str, str]]:
    """把一个 GitHub raw 地址展开为多条线路；非 GitHub 地址原样返回。"""
    m = RAW_GH_RE.match(raw_url)
    if not m:
        return [("direct", raw_url)]

    owner, repo, branch, path = m.groups()
    templates = {
        "direct": f"https://raw.githubusercontent.com/{owner}/{repo}/{branch}/{path}",
        "jsdelivr": f"https://cdn.jsdelivr.net/gh/{owner}/{repo}@{branch}/{path}",
        "fastly_jsdelivr": f"https://fastly.jsdelivr.net/gh/{owner}/{repo}@{branch}/{path}",
        "gh_proxy": f"https://gh-proxy.org/raw.githubusercontent.com/{owner}/{repo}/{branch}/{path}",
        "ghproxy_net": f"https://ghproxy.net/raw.githubusercontent.com/{owner}/{repo}/{branch}/{path}",
        "gh_llkk": f"https://gh.llkk.cc/raw.githubusercontent.com/{owner}/{repo}/{branch}/{path}",
    }
    enabled = set(cfg["mirrors"]["enabled"])
    order = cfg["mirrors"]["order"]
    result = [(name, templates[name]) for name in order if name in enabled and name in templates]
    for name, url in templates.items():
        if name in enabled and all(n != name for n, _ in result):
            result.append((name, url))
    return result


def fetch_with_mirrors(
    raw_url: str, cfg: Dict[str, Any], timeout: float
) -> Tuple[bool, str, int, str, str, str, List[Tuple[str, str]]]:
    """依次尝试各线路。返回 (ok, text, latency, error, mirror_name, url, all_mirrors)"""
    mirrors = expand_mirrors(raw_url, cfg)
    errors: List[str] = []
    for name, url in mirrors:
        ok, text, elapsed, err = http_get(url, timeout=timeout)
        if ok:
            return True, text, elapsed, "", name, url, mirrors
        errors.append(f"{name}:{err}")
    return False, "", 0, "; ".join(errors[:3]), "", mirrors[0][1], mirrors


# ---------------------------------------------------------------- 候选源发现

def slugify(text: str) -> str:
    s = re.sub(r"[^\w\u4e00-\u9fff-]+", "-", text.strip()).strip("-").lower()
    return s[:40] or "source"


def discover_candidates(cfg: Dict[str, Any], quiet: bool) -> Dict[str, Dict[str, Any]]:
    candidates: Dict[str, Dict[str, Any]] = {}

    def add(raw_url: str, name: str, sid: str, catalog: str, priority: int) -> None:
        if not raw_url.lower().endswith(".js"):
            return
        low_name = name.lower()
        low_id = sid.lower()
        for kw in cfg.get("exclude_keywords", []):
            if kw.lower() in low_name or kw.lower() in low_id:
                return
        if sid not in candidates or priority < candidates[sid]["priority"]:
            candidates[sid] = {
                "id": sid,
                "name": name,
                "raw_url": raw_url,
                "catalog": catalog,
                "priority": priority,
            }

    for cat in cfg.get("catalogs", []):
        ok, text, elapsed, err, mirror, _, mirrors = fetch_with_mirrors(cat["url"], cfg, timeout=10.0)
        log(f"清单 {cat['name']} [{mirror}]: {'OK' if ok else err} ({elapsed}ms)", quiet)
        if not ok:
            continue
        if cat["type"] == "readme":
            urls = URL_IN_TEXT_RE.findall(text)
            for u in urls:
                u = u.rstrip("`.,;")
                if not RAW_GH_RE.match(u):
                    continue
                if cat.get("filter") and cat["filter"] not in u:
                    continue
                parts = RAW_GH_RE.match(u).group(4).split("/")
                # 兼容两种目录结构：<name>/latest.js 与 <id>/<name>.js
                sid = parts[0] if len(parts) >= 2 and parts[1] == "latest.js" else parts[-1].replace(".js", "")
                add(u, sid, sid, cat["name"], 1)
        elif cat["type"] == "sources_json":
            try:
                data = json.loads(text)
            except json.JSONDecodeError:
                log(f"清单 {cat['name']} 不是合法 JSON", quiet)
                continue
            items = data.get("sources", data) if isinstance(data, dict) else data
            for item in items:
                if not isinstance(item, dict) or not item.get("url"):
                    continue
                sid = str(item.get("id") or slugify(str(item.get("name", "src"))))
                add(item["url"], str(item.get("name", sid)), sid, cat["name"], 2)

    for extra in cfg.get("extra_sources", []):
        sid = str(extra.get("id") or slugify(str(extra.get("name", "custom"))))
        add(extra["url"], str(extra.get("name", sid)), sid, "用户自定义", 0)

    log(f"共发现 {len(candidates)} 个候选源", quiet)
    return candidates


# ---------------------------------------------------------------- 脚本解析与探测

def parse_header(text: str) -> Dict[str, str]:
    head = "\n".join(text.splitlines()[:40])
    tags: Dict[str, str] = {}
    for line in head.splitlines():
        m = HEADER_TAG_RE.search(line.strip())
        if m:
            tags[m.group(1).lower()] = m.group(2).strip()
    return tags


def validate_script(text: str, min_bytes: int) -> Tuple[bool, str]:
    if len(text.encode("utf-8")) < min_bytes:
        return False, "too_short"
    if "<!doctype" in text[:200].lower() or "<html" in text[:200].lower():
        return False, "html_page"
    if "globalThis.lx" not in text:
        return False, "no_lx_api"
    # 兼容压缩/混淆后的脚本（EVENT_NAMES 被重命名，但事件名字符串仍在）
    if "inited" not in text and "initialize" not in text:
        return False, "no_inited"
    if "request" not in text and "initialize" not in text:
        return False, "no_request_handler"
    return True, ""


def extract_endpoints(text: str, cfg: Dict[str, Any], limit: int) -> List[Tuple[str, int, str]]:
    excluded = set(cfg["selection"]["exclude_hosts"])
    seen: set = set()
    endpoints: List[Tuple[str, int, str]] = []
    for url in URL_IN_TEXT_RE.findall(text):
        url = url.rstrip("`'\".,;)}]>")
        parsed = urllib.parse.urlparse(url)
        host = (parsed.hostname or "").lower()
        if not host or "." not in host and not re.match(r"^\d+\.\d+\.\d+\.\d+$", host):
            continue
        if host in excluded or any(host.endswith("." + d) for d in excluded):
            continue
        if host in ("0.0.0.0", "127.0.0.1", "localhost") or host.startswith("192.168.") or host.startswith("10."):
            continue
        try:
            port = parsed.port or (443 if parsed.scheme == "https" else 80)
        except ValueError:
            continue
        if parsed.scheme not in ("http", "https"):
            continue
        key = (host, port)
        if key in seen:
            continue
        seen.add(key)
        endpoints.append((host, port, parsed.scheme))
        if len(endpoints) >= limit:
            break
    return endpoints


def probe_endpoint(ep: Tuple[str, int, str], timeout: float) -> Tuple[bool, int, str]:
    host, port, _ = ep
    start = time.perf_counter()
    try:
        infos = socket.getaddrinfo(host, port, proto=socket.IPPROTO_TCP)
    except socket.gaierror:
        return False, 0, "dns_nxdomain"
    except Exception:  # noqa: BLE001
        return False, 0, "dns_error"

    last_err = "connect_failed"
    for family, socktype, proto, _, sockaddr in infos[:3]:
        try:
            with socket.socket(family, socktype, proto) as s:
                s.settimeout(timeout)
                s.connect(sockaddr)
            return True, int((time.perf_counter() - start) * 1000), ""
        except socket.timeout:
            last_err = "timeout"
        except ConnectionRefusedError:
            last_err = "conn_refused"
        except OSError as e:
            last_err = f"net:{e.errno}"
    return False, 0, last_err


def probe_all(endpoints: List[Tuple[str, int, str]], timeout: float, workers: int) -> List[Dict[str, Any]]:
    if not endpoints:
        return []
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        futs = {pool.submit(probe_endpoint, ep, timeout): ep for ep in endpoints}
        out: List[Dict[str, Any]] = []
        for fut in concurrent.futures.as_completed(futs):
            ep = futs[fut]
            ok, latency, err = fut.result()
            out.append({
                "host": ep[0],
                "port": ep[1],
                "scheme": ep[2],
                "ok": ok,
                "latency_ms": latency,
                "error": err,
            })
    return sorted(out, key=lambda x: (not x["ok"], x["latency_ms"]))


def inspect_quality_batch(checked: List[Dict[str, Any]], quiet: bool) -> Dict[str, Dict[str, Any]]:
    """在只读 lx 沙箱中试运行有效脚本，提取 inited 声明的音质能力（可选增强）。"""
    items = [{"id": i["id"], "code": i["code"]} for i in checked if i.get("script_available") and i.get("code")]
    if not items:
        return {}
    inspector = BASE_DIR / "inspect_qualitys.js"
    if not inspector.exists():
        return {}
    try:
        proc = subprocess.run(
            ["node", str(inspector)],
            input=json.dumps(items, ensure_ascii=False),
            capture_output=True,
            text=True,
            timeout=45,
            encoding="utf-8",
        )
        if proc.returncode != 0:
            log(f"音质能力检测跳过：{proc.stderr.strip()[:120]}", quiet)
            return {}
        data = json.loads(proc.stdout)
        result = {d["id"]: d for d in data if isinstance(d, dict) and d.get("id")}
        good = sum(1 for d in result.values() if d.get("lossless"))
        log(f"音质能力检测：{len(result)} 个有效脚本，其中 {good} 个支持无损", quiet)
        return result
    except Exception as e:  # noqa: BLE001
        log(f"音质能力检测不可用（已忽略）：{e}", quiet)
        return {}


def parse_last_update(header: Dict[str, str]) -> Optional[dt.date]:
    raw = header.get("lastupdate") or header.get("date") or ""
    m = re.search(r"(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})", raw)
    if m:
        try:
            return dt.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        except ValueError:
            return None
    return None


# ---------------------------------------------------------------- 评分

def score_candidate(info: Dict[str, Any], history: Dict[str, Any], cfg: Dict[str, Any]) -> Dict[str, Any]:
    sel = cfg["selection"]
    header = info.get("header", {})
    endpoints = info.get("endpoints", [])
    ok_endpoints = [e for e in endpoints if e["ok"]]
    ok_rate = len(ok_endpoints) / len(endpoints) if endpoints else 0.0
    avg_latency = (
        sum(e["latency_ms"] for e in ok_endpoints) / len(ok_endpoints) if ok_endpoints else 0
    )

    score = 0.0
    if info["script_available"]:
        score += 30
    if info["best_mirror"]:
        score += 20
        if info["best_mirror"] == "direct":
            score += 3
    if endpoints:
        score += 25 * ok_rate
        score += 10 * max(0.0, 1.0 - avg_latency / 1500.0)
    else:
        score += 8

    last_update = parse_last_update(header)
    stale_days = (dt.date.today() - last_update).days if last_update else None
    if stale_days is not None and stale_days <= 90:
        score += 5
    if stale_days is not None and stale_days > sel["max_stale_days"]:
        score -= 12

    fails = int(history.get("consecutive_failures", 0))
    score -= min(24, fails * 8)
    if info.get("primary_bonus"):
        score += 4  # 抑制无意义的主源抖动

    # 无损音质优先：支持 flac / flac24bit / hires / master 的源获得加权
    qinfo = info.get("quality_info") or {}
    lossless = bool(qinfo.get("lossless"))
    flac24 = bool(qinfo.get("flac24"))
    qualitys = qinfo.get("qualitys") or {}
    platforms = qinfo.get("platforms") or []
    if sel.get("prefer_lossless", True) and lossless:
        bonus = float(sel.get("lossless_bonus", 12))
        score += bonus
        if flac24:
            score += bonus * 0.35
        if len(platforms) >= 5:
            score += bonus * 0.15

    score = max(0.0, min(100.0, round(score, 1)))
    if score >= 75 and ok_rate >= 0.45:
        status = "可用"
    elif score >= sel["min_score"] and ok_rate >= 0.25:
        status = "异常"
    else:
        status = "失效"

    return {
        "id": info["id"],
        "name": info.get("name") or header.get("name") or info["id"],
        "version": header.get("version", ""),
        "author": header.get("author", ""),
        "last_update": header.get("lastupdate", ""),
        "description": header.get("description", ""),
        "catalog": info["catalog"],
        "url": info["best_url"],
        "mirror": info["best_mirror"],
        "mirrors": [{"name": n, "url": u} for n, u in info["all_mirrors"]],
        "script_available": info["script_available"],
        "script_error": info["script_error"],
        "script_latency_ms": info["script_latency_ms"],
        "endpoints_total": len(endpoints),
        "endpoints_ok": len(ok_endpoints),
        "endpoint_ok_rate": round(ok_rate, 3),
        "avg_latency_ms": int(avg_latency),
        "endpoints": endpoints,
        "score": score,
        "status": status,
        "consecutive_failures": fails,
        "stale_days": stale_days,
        "lossless": lossless,
        "flac24bit": flac24,
        "qualitys": qualitys,
        "platforms": platforms,
    }


def select_diverse(scored: List[Dict[str, Any]], cfg: Dict[str, Any], prev_primary: str) -> List[Dict[str, Any]]:
    sel = cfg["selection"]
    usable = [s for s in scored if s["status"] in ("可用", "异常") and s["script_available"]]
    usable.sort(key=lambda x: (-x["score"], x["avg_latency_ms"], x["id"]))

    primary: List[Dict[str, Any]] = []
    used_authors: set = set()
    for s in usable:
        if s["status"] == "可用":
            primary.append(s)
            used_authors.add(s["author"] or s["id"])
            if len(primary) >= sel["primary_count"]:
                break
    if not primary and usable:
        primary = [usable[0]]
        used_authors.add(usable[0]["author"] or usable[0]["id"])

    backups: List[Dict[str, Any]] = []
    for s in usable:
        if s in primary:
            continue
        if s["author"] and s["author"] in used_authors:
            continue
        backups.append(s)
        used_authors.add(s["author"] or s["id"])
        if len(backups) >= sel["backup_count"]:
            break
    # 若去重后备用不足，放宽作者限制补齐
    if len(backups) < sel["backup_count"]:
        for s in usable:
            if s in primary or s in backups:
                continue
            backups.append(s)
            if len(backups) >= sel["backup_count"]:
                break

    chosen = primary + backups
    extras = [s for s in usable if s not in chosen][: max(0, sel["subscription_count"] - len(chosen))]
    result = chosen + extras
    for idx, s in enumerate(result):
        s["tier"] = "主源" if idx < len(primary) else ("备用" if idx < len(primary) + len(backups) else "候选")
    return result


# ---------------------------------------------------------------- 输出生成

def build_subscription(selected: List[Dict[str, Any]], cfg: Dict[str, Any], ts: str) -> str:
    items = []
    for s in selected:
        items.append({
            "id": s["id"],
            "name": s["name"],
            "url": s["url"],
            "mirror": s["mirror"],
            "mirrors": [m["url"] for m in s["mirrors"]],
            "version": s["version"],
            "author": s["author"],
            "score": s["score"],
            "status": s["status"],
            "tier": s["tier"],
            "lossless": s.get("lossless", False),
            "flac24bit": s.get("flac24bit", False),
        })
    doc = {
        "updatedAt": ts,
        "generator": "lx-music-autosource/keeper.py",
        "primary": selected[0]["id"] if selected else None,
        "sources": items,
    }
    return json.dumps(doc, ensure_ascii=False, indent=2) + "\n"


def build_bundle_js(
    selected: List[Dict[str, Any]],
    scripts: Dict[str, str],
    cfg: Dict[str, Any],
    ts: str,
    version: str,
) -> str:
    """生成定制入口源：内联当前最健康的若干上游脚本，并做统一初始化与顺序容错。"""
    bundle = [s for s in selected if s["id"] in scripts][: cfg["selection"]["bundle_count"]]
    sub_url = cfg.get("subscription_url", "")
    status_url = cfg.get("status_page_url", "")
    alert_hours = cfg["selection"]["alert_after_hours"]
    built_ms = now_ms()

    parts: List[str] = []
    parts.append(f"""/**
 * @name         自愈聚合音源
 * @description 无损优先·自动优选主备源·多线路容错·定时自愈更新（只读沙箱兼容版）
 * @version      {version}-r3
 * @author       lx-music-autosource
 * @homepage     {sub_url or status_url or 'https://github.com'}
 * @generated    {ts}
 * @update       本文件由 keeper.py 自动生成并定时刷新，请勿手工编辑
 */

/**
 * 工作原理：
 *  1. 本文件内联了当前检测到的最健康且优先支持无损的上游脚本（按健康评分排序）；
 *  2. 加载时拦截各上游脚本的 inited / request 事件，合并音质能力后统一向洛雪音乐注册；
 *  3. 请求 musicUrl 时优先路由到声明支持目标音质（flac / flac24bit / hires / master）的源，失败再切换；
 *  4. 当本文件超过 {alert_hours} 小时未刷新时，提示更新（云端 Actions 或本地计划任务会自动刷新）。
 *
 * 订阅清单：{sub_url or '本地 sources.json'}
 * 状态页面：{status_url or '本地 status.html'}
 * 仅用于个人技术学习与交流，请支持正版音乐。
 */

(function () {{
  'use strict';
  // 洛雪沙箱中 globalThis.lx 可能是只读属性，不可直接赋值；
  // 改为通过函数参数遮蔽 globalThis，向上游脚本提供代理 lx。
  const rawLx = globalThis.lx;
  if (!rawLx) return;
  const EV = rawLx.EVENT_NAMES;
  const handlers = [];
  const mergedSources = {{}};
  const loadErrors = [];

  function normalizeQualitys(list) {{
    const out = Array.from(new Set(list || []));
    // 将社区常见的 hires/master/24bit 标记归一化为洛雪标准无损档位
    if (out.some(function (q) {{ return /^(flac24|hires|master|24bit)$/i.test(q); }}) && out.indexOf('flac24bit') === -1) {{
      out.push('flac24bit');
    }}
    if (out.some(function (q) {{ return /^(flac|flac24bit|hires|master)$/i.test(q); }}) && out.indexOf('flac') === -1) {{
      out.push('flac');
    }}
    return out;
  }}

  function mergeSources(target, incoming) {{
    const src = incoming || {{}};
    for (const key of Object.keys(src)) {{
      const cur = target[key];
      const add = src[key] || {{}};
      if (!cur) {{
        target[key] = Object.assign({{}}, add, {{ qualitys: normalizeQualitys(add.qualitys) }});
        continue;
      }}
      const qs = new Set([].concat(cur.qualitys || [], add.qualitys || []));
      const acts = new Set([].concat(cur.actions || [], add.actions || []));
      target[key] = Object.assign({{}}, cur, add, {{
        qualitys: normalizeQualitys(Array.from(qs)),
        actions: Array.from(acts),
        name: cur.name || add.name,
      }});
    }}
  }}

  function makeProxy(qualitys) {{
    const proxy = Object.create(rawLx);
    Object.defineProperty(proxy, 'on', {{
      configurable: true,
      writable: true,
      value: function (event, handler) {{
        if (event === EV.request) {{
          handlers.push({{ fn: handler, qualitys: qualitys || {{}} }});
        }} else {{
          rawLx.on.call(rawLx, event, handler);
        }}
      }}
    }});
    Object.defineProperty(proxy, 'send', {{
      configurable: true,
      writable: true,
      value: function (event, data) {{
        if (event === EV.inited) {{
          mergeSources(mergedSources, data && data.sources);
          return;
        }}
        if (event === EV.updateAlert) return; // 由入口源统一提醒
        rawLx.send.call(rawLx, event, data);
      }}
    }});
    return proxy;
  }}

  function runBundled(label, fn, qualitys) {{
    const scope = {{ lx: makeProxy(qualitys) }};
    scope.globalThis = scope;
    scope.window = scope;
    scope.self = scope;
    try {{
      fn(scope);
    }} catch (e) {{
      loadErrors.push(label + ': ' + (e && e.message ? e.message : String(e)));
    }}
  }}

  function supportsQuality(entry, source, want) {{
    const map = entry.qualitys;
    if (!map || Object.keys(map).length === 0) return true;
    const list = source && map[source] ? map[source] : [].concat(...Object.values(map));
    if (list.indexOf(want) !== -1) return true;
    if (want === 'flac24bit') {{
      return list.some(function (q) {{ return /^(flac24|hires|master|24bit)$/i.test(q); }});
    }}
    if (want === 'flac') {{
      return list.some(function (q) {{ return /^(flac24bit|flac24|hires|master)$/i.test(q); }});
    }}
    return false;
  }}
""")

    for idx, s in enumerate(bundle):
        code = scripts[s["id"]]
        # 去除可能存在的 shebang，避免 IIFE 内语法问题
        code = re.sub(r"^#!.*\r?\n", "", code)
        label = f"{s['name']} {s['version']}".replace("*/", "* /")
        qualitys_json = json.dumps(s.get("qualitys") or {}, ensure_ascii=False)
        lossless_tag = "无损" if s.get("lossless") else "普通"
        parts.append(f"""
  // ============ 上游源 {idx + 1}/{len(bundle)}: {label} | 评分 {s['score']} | {lossless_tag} ============
  runBundled({json.dumps(label, ensure_ascii=False)}, function (globalThis) {{
{code}
  }}, {qualitys_json});
""")

    parts.append(f"""
  // 注册统一请求入口：按目标音质优先路由，失败自动切换下一个
  rawLx.on(EV.request, function (payload) {{
    const want = payload && payload.info && payload.info.type;
    const source = payload && payload.source;
    let list = handlers.slice();
    if (want) {{
      list.sort(function (a, b) {{
        return (supportsQuality(b, source, want) ? 1 : 0) - (supportsQuality(a, source, want) ? 1 : 0);
      }});
      const capable = list.filter(function (h) {{ return supportsQuality(h, source, want); }});
      if (capable.length) list = capable;
    }}
    let chain = Promise.reject(new Error('no available upstream source'));
    for (let i = 0; i < list.length; i++) {{
      const entry = list[i];
      chain = chain.catch(function () {{
        return Promise.resolve().then(function () {{
          return entry.fn(payload);
        }});
      }});
    }}
    return chain;
  }});

  rawLx.send(EV.inited, {{
    openDevTools: false,
    sources: mergedSources
  }});

  // 超过阈值未刷新时主动提醒（自愈任务正常情况下会自动更新本文件）
  const BUILT_AT = {built_ms};
  const ALERT_AFTER_MS = {alert_hours} * 3600 * 1000;
  try {{
    if (typeof Date !== 'undefined' && Date.now() - BUILT_AT > ALERT_AFTER_MS) {{
      rawLx.send(EV.updateAlert, {{
        log: '自愈聚合音源已有超过 {alert_hours} 小时未刷新，建议运行 keeper.py 或检查 GitHub Actions 自动更新任务。\\n当前加载失败的上游源：' + (loadErrors.join('; ') || '无'),
        updateUrl: {json.dumps(sub_url, ensure_ascii=False)}
      }});
    }}
  }} catch (e) {{}}
}})();
""")
    return "\n".join(parts)


def build_status_html(report: Dict[str, Any], cfg: Dict[str, Any]) -> str:
    esc = html.escape
    rows = []
    for s in report["sources"]:
        tier = s.get("tier", "候选")
        badge_cls = {"主源": "primary", "备用": "backup", "候选": "candidate"}.get(tier, "candidate")
        status_cls = {"可用": "ok", "异常": "warn", "失效": "bad"}.get(s["status"], "bad")
        if s.get("flac24bit"):
            quality_html = '<span class="badge hi">Hi-Res</span>'
        elif s.get("lossless"):
            quality_html = '<span class="badge lossless">FLAC</span>'
        else:
            quality_html = '<span class="meta">有损</span>'
        bar = max(0, min(100, s["score"]))
        mirrors = " · ".join(
            f'<span class="chip {"active" if m["name"] == s["mirror"] else ""}">{esc(m["name"])}</span>'
            for m in s["mirrors"][:5]
        )
        rows.append(f"""
        <tr>
          <td><span class="badge {badge_cls}">{esc(tier)}</span></td>
          <td>
            <div class="sname">{esc(s['name'])}</div>
            <div class="meta">{esc(s['id'])} · {esc(s['version'] or '版本未标注')} · {esc(s['author'] or '作者未标注')}</div>
          </td>
          <td><span class="badge {status_cls}">{esc(s['status'])}</span></td>
          <td>{quality_html}</td>
          <td>
            <div class="score"><span>{s['score']:.1f}</span><div class="bar"><i style="width:{bar:.0f}%"></i></div></div>
          </td>
          <td>{s['endpoints_ok']}/{s['endpoints_total']} <span class="meta">({s['endpoint_ok_rate']*100:.0f}%)</span></td>
          <td>{s['avg_latency_ms']} ms</td>
          <td>{mirrors}</td>
          <td><a href="{esc(s['url'])}" target="_blank" rel="noopener">脚本</a></td>
        </tr>""")

    sub_url = esc(cfg.get("subscription_url", ""))
    display_url = sub_url.replace("REPLACE_OWNER/REPLACE_REPO", "你的用户名/你的仓库") if sub_url else "（部署后填写）"
    changes = report.get("changes", [])
    change_html = "".join(f"<li>{esc(c)}</li>" for c in changes) or "<li>本次无主备切换</li>"

    return f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>洛雪音乐源 · 自愈状态报告</title>
<style>
  :root {{ --bg:#f6f8fb; --card:#fff; --text:#1a2233; --muted:#66748c; --line:#e5eaf2; --blue:#2563eb; --green:#16a34a; --amber:#d97706; --red:#dc2626; }}
  * {{ box-sizing:border-box; }}
  body {{ margin:0; background:var(--bg); color:var(--text); font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif; }}
  .wrap {{ max-width:1180px; margin:0 auto; padding:28px 20px 60px; }}
  h1 {{ font-size:24px; margin:0 0 6px; }}
  .sub {{ color:var(--muted); margin-bottom:22px; }}
  .cards {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:14px; margin-bottom:22px; }}
  .card {{ background:var(--card); border:1px solid var(--line); border-radius:12px; padding:16px 18px; }}
  .card .k {{ color:var(--muted); font-size:12px; }}
  .card .v {{ font-size:22px; font-weight:650; margin-top:4px; }}
  .card .v small {{ font-size:12px; color:var(--muted); font-weight:400; }}
  .panel {{ background:var(--card); border:1px solid var(--line); border-radius:12px; padding:18px 20px; margin-bottom:20px; }}
  .panel h2 {{ font-size:16px; margin:0 0 12px; }}
  code {{ background:#eef2f8; padding:2px 6px; border-radius:5px; font-size:12px; word-break:break-all; }}
  table {{ width:100%; border-collapse:collapse; font-size:13px; }}
  th,td {{ padding:11px 10px; border-bottom:1px solid var(--line); text-align:left; vertical-align:middle; }}
  th {{ color:var(--muted); font-weight:600; font-size:12px; }}
  tr:last-child td {{ border-bottom:none; }}
  .sname {{ font-weight:600; }}
  .meta {{ color:var(--muted); font-size:11px; }}
  .badge {{ display:inline-block; padding:2px 8px; border-radius:99px; font-size:11px; font-weight:600; white-space:nowrap; }}
  .primary {{ background:#dbeafe; color:#1d4ed8; }} .backup {{ background:#ede9fe; color:#6d28d9; }} .candidate {{ background:#f1f5f9; color:#475569; }}
  .ok {{ background:#dcfce7; color:#15803d; }} .warn {{ background:#fef3c7; color:#b45309; }} .bad {{ background:#fee2e2; color:#b91c1c; }}
  .badge.lossless {{ background:#e0f2fe; color:#0369a1; }} .badge.hi {{ background:#fef3c7; color:#92400e; }}
  .score span {{ font-weight:650; margin-right:6px; }}
  .bar {{ display:inline-block; width:62px; height:6px; background:#edf1f7; border-radius:99px; overflow:hidden; vertical-align:middle; }}
  .bar i {{ display:block; height:100%; background:var(--blue); }}
  .chip {{ display:inline-block; padding:1px 6px; border-radius:4px; background:#f1f5f9; color:#64748b; font-size:10px; margin:1px; }}
  .chip.active {{ background:#dbeafe; color:#1d4ed8; font-weight:600; }}
  ul {{ margin:0; padding-left:20px; color:var(--muted); }}
  a {{ color:var(--blue); text-decoration:none; }}
</style>
</head>
<body>
<div class="wrap">
  <h1>洛雪音乐源 · 自愈状态报告</h1>
  <div class="sub">最近检测：{esc(report['updatedAt'])} · 自动生成，源失效后由定时自愈任务刷新</div>
  <div class="cards">
    <div class="card"><div class="k">当前主源</div><div class="v">{esc(report.get('primary') or '暂无')}</div></div>
    <div class="card"><div class="k">可用 / 异常 / 失效</div><div class="v">{report['summary']['可用']} <small>/ {report['summary']['异常']} / {report['summary']['失效']}</small></div></div>
    <div class="card"><div class="k">候选源总数</div><div class="v">{len(report['sources'])}</div></div>
    <div class="card"><div class="k">生成版本</div><div class="v">{esc(report['version'])}</div></div>
  </div>
  <div class="panel">
    <h2>导入方式（只需导入一次，固定地址内容自动更新）</h2>
    <p>洛雪音乐 → 设置 → 基本设置 → 音乐来源 → 自定义源管理 → 在线导入，粘贴：<br><code>{display_url}</code></p>
    <p class="meta">同时导入 <code>sources.json</code> 作为订阅清单（支持订阅的客户端/加载器），并把「请求超时」设为 4~6 秒、音质设为「较高」。</p>
  </div>
  <div class="panel">
    <h2>本次变更</h2>
    <ul>{change_html}</ul>
  </div>
  <div class="panel">
    <h2>音源健康明细</h2>
    <div style="overflow-x:auto">
    <table>
      <thead><tr><th>层级</th><th>音源</th><th>状态</th><th>音质</th><th>评分</th><th>API 端点</th><th>平均延迟</th><th>可用线路</th><th>地址</th></tr></thead>
      <tbody>{''.join(rows)}</tbody>
    </table>
    </div>
  </div>
  <div class="sub">说明：仅整理公开音源脚本与可用性检测，不托管音频内容。请仅用于个人技术学习交流，尊重版权、支持正版。</div>
</div>
</body>
</html>
"""


# ---------------------------------------------------------------- 主流程

def main() -> int:
    ap = argparse.ArgumentParser(description="洛雪音乐源自愈更新引擎")
    ap.add_argument("--ci", action="store_true", help="CI 模式：异常时仍尽量输出报告")
    ap.add_argument("--config", default=str(CONFIG_PATH), help="配置文件路径")
    ap.add_argument("--quiet", action="store_true", help="减少输出")
    args = ap.parse_args()

    cfg = json.loads(Path(args.config).read_text(encoding="utf-8"))
    state = json.loads(STATE_PATH.read_text(encoding="utf-8")) if STATE_PATH.exists() else {}
    history = state.get("history", {})
    prev_primary = state.get("primary")
    prev_tiers = {s["id"]: s.get("tier") for s in state.get("sources", [])}
    ts = now_iso()
    version = dt.datetime.now().strftime("%Y.%m.%d.%H%M")

    candidates = discover_candidates(cfg, args.quiet)
    if not candidates:
        log("未发现任何候选源，保留现有输出", args.quiet)
        return 0 if args.ci else 1

    probe_cfg = cfg["probe"]
    min_bytes = probe_cfg["min_script_bytes"]
    timeout = probe_cfg["timeout"]
    workers = probe_cfg["max_workers"]
    max_eps = probe_cfg["max_endpoints_per_source"]

    def check_one(item: Dict[str, Any]) -> Dict[str, Any]:
        ok, text, elapsed, err, mirror, url, mirrors = fetch_with_mirrors(
            item["raw_url"], cfg, timeout=timeout * 2
        )
        info = dict(item)
        info["script_available"] = ok
        info["script_error"] = err
        info["script_latency_ms"] = elapsed
        info["best_mirror"] = mirror
        info["best_url"] = url
        info["all_mirrors"] = mirrors
        info["header"] = {}
        info["endpoints"] = []
        if ok:
            valid, reason = validate_script(text, min_bytes)
            if valid:
                info["header"] = parse_header(text)
                info["code"] = text
                info["endpoints"] = probe_all(
                    extract_endpoints(text, cfg, max_eps), timeout, workers
                )
            else:
                info["script_available"] = False
                info["script_error"] = reason
        return info

    log(f"开始检测 {len(candidates)} 个候选源（脚本 + API 端点）...", args.quiet)
    with concurrent.futures.ThreadPoolExecutor(max_workers=min(8, len(candidates))) as pool:
        checked = list(pool.map(check_one, candidates.values()))

    quality_map = inspect_quality_batch(checked, args.quiet)
    for info in checked:
        info["quality_info"] = quality_map.get(info["id"], {})

    # 状态持久化：连续失败计数
    new_history: Dict[str, Any] = {}
    for info in checked:
        sid = info["id"]
        h = dict(history.get(sid, {}))
        failed = not info["script_available"]
        h["consecutive_failures"] = int(h.get("consecutive_failures", 0)) + 1 if failed else 0
        h["last_status"] = "失效" if failed else "可用"
        h["last_error"] = info["script_error"] or None
        h["last_check"] = ts
        if not failed:
            h["last_ok"] = ts
        new_history[sid] = h

    for info in checked:
        if info["id"] == prev_primary and info["script_available"]:
            info["primary_bonus"] = True

    scored = [score_candidate(info, new_history.get(info["id"], {}), cfg) for info in checked]
    selected = select_diverse(scored, cfg, prev_primary or "")
    scripts = {info["id"]: info["code"] for info in checked if info.get("code")}

    changes: List[str] = []
    current_primary = selected[0]["id"] if selected else None
    if current_primary and prev_primary and current_primary != prev_primary:
        changes.append(f"主源已自动切换：{prev_primary} → {current_primary}")
    elif current_primary:
        changes.append(f"主源保持稳定：{current_primary}")
    for s in selected:
        old = prev_tiers.get(s["id"])
        if old and old != s["tier"]:
            changes.append(f"{s['name']} 层级变更：{old} → {s['tier']}")
        if s["consecutive_failures"] > 0:
            changes.append(f"{s['name']} 曾连续失败 {s['consecutive_failures']} 次，本次已恢复")

    summary = {
        "可用": sum(1 for s in scored if s["status"] == "可用"),
        "异常": sum(1 for s in scored if s["status"] == "异常"),
        "失效": sum(1 for s in scored if s["status"] == "失效"),
    }

    report = {
        "updatedAt": ts,
        "version": version,
        "primary": current_primary,
        "summary": summary,
        "changes": changes,
        "sources": scored,
    }

    report["history"] = new_history
    atomic_write(STATE_PATH, json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    atomic_write(BASE_DIR / "sources.json", build_subscription(selected, cfg, ts))
    atomic_write(
        BASE_DIR / "custom-source.js",
        build_bundle_js(selected, scripts, cfg, ts, version),
    )
    atomic_write(BASE_DIR / "status.html", build_status_html(report, cfg))

    log(
        f"完成：主源={current_primary or '无'} | 可用{summary['可用']} 异常{summary['异常']} 失效{summary['失效']} "
        f"| 内联{len([s for s in selected if s['id'] in scripts][:cfg['selection']['bundle_count']])}个源",
        args.quiet,
    )
    for s in selected[:5]:
        log(f"  [{s['tier']}] {s['name']}  score={s['score']}  endpoints={s['endpoints_ok']}/{s['endpoints_total']}  mirror={s['mirror']}", args.quiet)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"keeper 运行异常：{exc}", file=sys.stderr)
        sys.exit(0 if "--ci" in sys.argv else 1)
