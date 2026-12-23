# 洛雪音乐源 · 自愈订阅与定制入口源

> 固定导入地址 + 定时健康检测 + 无损音质优先 + 自动优选主备源 + 按音质智能路由

本项目为 [LX Music / 洛雪音乐助手](https://github.com/lyswhut/lx-music-desktop) 提供一份**可长期运行、源失效后自动更新**的自定义源方案。核心思路是不押注单个易失效的音源，而是定期从社区公开清单发现候选源、实测健康度、动态优选主备并生成容错入口。

## 用途说明与免责声明

- **仅用于个人技术学习研究**：项目只做公开脚本的可用性探测、健康度评分、多线路容错与失效自动切换等工程实践，**不托管、不分发任何音频内容**，不提供付费内容或绕过付费的能力，不用于任何商业用途。
- **尊重上游作者与社区**：清单中的音源脚本全部来自社区已公开仓库，版权与维护权归各自作者所有；本项目未改写上游脚本的解析逻辑，只在入口层做初始化事件合并与故障切换，并保留原始来源链接。
- **不推广、不引流、不收费**：不面向他人组织分发，也没有任何变现行为。若某位作者不希望自己的脚本被纳入检测清单，或认为本仓库有不妥之处，请提 Issue 或留言，会在第一时间移除或下线。
- **支持正版**：请通过正规平台收听、购买数字音乐。

## 快速使用

在洛雪音乐客户端（建议 v2.6.0 及以上）中：

**设置 → 基本设置 → 音乐来源 → 自定义源管理 → 在线导入**

粘贴以下**固定地址**（只需导入一次，内容由定时自愈任务自动刷新）：

| 用途 | 地址 |
|---|---|
| 主导入地址 | `https://raw.githubusercontent.com/wuhui8201/lx-music-autosource/main/custom-source.js` |
| 国内加速地址 | `https://gh-proxy.org/raw.githubusercontent.com/wuhui8201/lx-music-autosource/main/custom-source.js` |
| 备用加速地址 | `https://ghproxy.net/https://raw.githubusercontent.com/wuhui8201/lx-music-autosource/main/custom-source.js` |
| 订阅清单 | `https://raw.githubusercontent.com/wuhui8201/lx-music-autosource/main/sources.json` |
| 健康状态报告 | `https://raw.githubusercontent.com/wuhui8201/lx-music-autosource/main/status.html` |

导入后勾选启用并设为默认源，**重启客户端**生效。建议将「请求超时」设为 **4~6 秒**；想要无损下载，在音质设置中选择 **FLAC / 无损**（上游支持时还会提供 `flac24bit` / `hires` / `master`）；支持订阅的客户端 / 加载器可额外导入 `sources.json`。

> **关于版本缓存**：请确保导入的脚本头部 `@version` 带 `-r2` 后缀（只读沙箱兼容版）。jsDelivr 的 `@main` 分支解析存在较长缓存延迟，可能返回旧脚本导致初始化失败，因此不再推荐作为自动更新入口；上述 `raw` 与 gh-proxy 线路均为实时拉取。

## 工作原理

```text
社区公开清单 + 自定义候选
        │
        ▼
多线路镜像展开（jsdelivr / gh-proxy / 直连 / ghproxy.net / fastly）
        │
        ▼
脚本规范校验（LX Music API / inited / request）+ API 端点 DNS/TCP 探测
        │
        ▼
健康评分排序（可用性、延迟、版本新鲜度、连续失败次数、主源稳定加权）
        │
        ▼
生成 sources.json / custom-source.js（内联最优主备源）/ status.html
        │
        ▼
GitHub Actions 每 3 小时自动复检并提交变更；入口源运行时按序故障切换
```

- **无损音质优先**：`inspect_qualitys.js` 在只读沙箱中试运行候选脚本，提取 `inited` 声明的真实音质能力；评分对支持 `flac` / `flac24bit` / `hires` / `master` 的源加权，优先内联无损源，并在合并 `sources` 时取各源音质并集，因此洛雪里可直接选择 FLAC / Hi-Res。
- **按音质智能路由**：请求 `musicUrl` 时优先调用声明支持目标音质的上游源，避免无损请求落到只有 128k/320k 的源上导致降质或失败；失败后再按健康度切换。
- **多线路择优**：实测国内直连 `raw.githubusercontent.com` 常超时，默认优先 `cdn.jsdelivr.net`，再依次回退其他线路。
- **入口容错**：`custom-source.js` 内联当前最优的 2 个上游脚本，拦截并合并初始化事件，不修改只读的 `globalThis.lx`；超过 24 小时未刷新时会在客户端弹出更新提醒。
- **自愈评分**：综合脚本规范、API 端点存活性、延迟、版本新鲜度与连续失败历史，并对当前主源做稳定加权以避免频繁抖动。
- **健康报告**：`status.html` 展示最近检测时间、主源、可用/异常/失效统计、各源评分与明细。

## 自动更新

### 云端（本仓库默认启用）

`.github/workflows/auto-update.yml` 每 3 小时（UTC `17 */3 * * *`）执行一次 `python keeper.py --ci`，检测到主备源变化或产物变更时自动提交。也支持在 Actions 页面手动点 **Run workflow** 立即检测。

因为导入地址固定不变，客户端只需在发现源异常时重启，或等待更新提醒后重新加载即可。

### 本地 Windows（可选）

以管理员身份运行 `setup-windows.bat` 注册每 3 小时计划任务；`uninstall-windows.bat` 卸载；日志写入 `keeper.log`。手动立即刷新：

```bash
python keeper.py
node verify_bundle.js   # 校验入口源在模拟 LX Music 沙箱中的初始化
```

需要 Python 3.9+，仅使用标准库，无需安装第三方依赖。

## 文件说明

| 文件 | 作用 |
|---|---|
| `custom-source.js` | **定制入口源**，洛雪导入的就是它（内联主备源 + 故障切换） |
| `sources.json` | 按健康度排序的订阅清单，含全部可用线路 |
| `status.html` / `status.json` | 可视化健康报告与连续失败历史 |
| `keeper.py` | 自愈引擎：发现、探测、评分、生成产物 |
| `config.json` | 候选清单、镜像顺序、探测与优选策略配置 |
| `.github/workflows/auto-update.yml` | 云端定时自愈工作流 |
| `verify_bundle.js` | 入口源初始化、无损音质与容错链路校验脚本 |
| `inspect_qualitys.js` | 只读沙箱试运行候选脚本，提取音质能力 |
| `setup-windows.bat` / `install-task.ps1` / `run-keeper.ps1` / `uninstall-windows.bat` | Windows 计划任务安装与卸载 |

## 常见配置

在 `config.json` 中可调整：

- `catalogs`：社区清单来源（默认 `pdone/lx-music-source`、`910j/lx-music-source`）
- `extra_sources`：追加自定义候选源地址
- `mirrors.order`：镜像线路优先级
- `probe.timeout` / `max_workers`：探测超时与并发
- `selection.bundle_count` / `min_score` / `alert_after_hours`：内联源数量、最低分数与更新提醒阈值

## 致谢

感谢所有公开维护 LX Music 自定义源的社区作者，以及 [LX Music](https://github.com/lyswhut/lx-music-desktop) 项目本身。本仓库仅做公开脚本的可用性检测与聚合封装，不托管任何音频资源。
