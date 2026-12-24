/**
 * @name         自愈聚合音源
 * @description 无损优先·自动优选主备源·多线路容错·定时自愈更新（只读沙箱兼容版）
 * @version      2026.12.24.0130-r3
 * @author       lx-music-autosource
 * @homepage     https://raw.githubusercontent.com/wuhui8201/lx-music-autosource/main/custom-source.js
 * @generated    2026-12-24T09:30:32+08:00
 * @update       本文件由 keeper.py 自动生成并定时刷新，请勿手工编辑
 */

/**
 * 工作原理：
 *  1. 本文件内联了当前检测到的最健康且优先支持无损的上游脚本（按健康评分排序）；
 *  2. 加载时拦截各上游脚本的 inited / request 事件，合并音质能力后统一向洛雪音乐注册；
 *  3. 请求 musicUrl 时优先路由到声明支持目标音质（flac / flac24bit / hires / master）的源，失败再切换；
 *  4. 当本文件超过 24 小时未刷新时，提示更新（云端 Actions 或本地计划任务会自动刷新）。
 *
 * 订阅清单：https://raw.githubusercontent.com/wuhui8201/lx-music-autosource/main/custom-source.js
 * 状态页面：https://raw.githubusercontent.com/wuhui8201/lx-music-autosource/main/status.html
 * 仅用于个人技术学习与交流，请支持正版音乐。
 */

(function () {
  'use strict';
  // 洛雪沙箱中 globalThis.lx 可能是只读属性，不可直接赋值；
  // 改为通过函数参数遮蔽 globalThis，向上游脚本提供代理 lx。
  const rawLx = globalThis.lx;
  if (!rawLx) return;
  const EV = rawLx.EVENT_NAMES;
  const handlers = [];
  const mergedSources = {};
  const loadErrors = [];

  function normalizeQualitys(list) {
    const out = Array.from(new Set(list || []));
    // 将社区常见的 hires/master/24bit 标记归一化为洛雪标准无损档位
    if (out.some(function (q) { return /^(flac24|hires|master|24bit)$/i.test(q); }) && out.indexOf('flac24bit') === -1) {
      out.push('flac24bit');
    }
    if (out.some(function (q) { return /^(flac|flac24bit|hires|master)$/i.test(q); }) && out.indexOf('flac') === -1) {
      out.push('flac');
    }
    return out;
  }

  function mergeSources(target, incoming) {
    const src = incoming || {};
    for (const key of Object.keys(src)) {
      const cur = target[key];
      const add = src[key] || {};
      if (!cur) {
        target[key] = Object.assign({}, add, { qualitys: normalizeQualitys(add.qualitys) });
        continue;
      }
      const qs = new Set([].concat(cur.qualitys || [], add.qualitys || []));
      const acts = new Set([].concat(cur.actions || [], add.actions || []));
      target[key] = Object.assign({}, cur, add, {
        qualitys: normalizeQualitys(Array.from(qs)),
        actions: Array.from(acts),
        name: cur.name || add.name,
      });
    }
  }

  function makeProxy(qualitys) {
    const proxy = Object.create(rawLx);
    Object.defineProperty(proxy, 'on', {
      configurable: true,
      writable: true,
      value: function (event, handler) {
        if (event === EV.request) {
          handlers.push({ fn: handler, qualitys: qualitys || {} });
        } else {
          rawLx.on.call(rawLx, event, handler);
        }
      }
    });
    Object.defineProperty(proxy, 'send', {
      configurable: true,
      writable: true,
      value: function (event, data) {
        if (event === EV.inited) {
          mergeSources(mergedSources, data && data.sources);
          return;
        }
        if (event === EV.updateAlert) return; // 由入口源统一提醒
        rawLx.send.call(rawLx, event, data);
      }
    });
    return proxy;
  }

  function runBundled(label, fn, qualitys) {
    const scope = { lx: makeProxy(qualitys) };
    scope.globalThis = scope;
    scope.window = scope;
    scope.self = scope;
    try {
      fn(scope);
    } catch (e) {
      loadErrors.push(label + ': ' + (e && e.message ? e.message : String(e)));
    }
  }

  function supportsQuality(entry, source, want) {
    const map = entry.qualitys;
    if (!map || Object.keys(map).length === 0) return true;
    const list = source && map[source] ? map[source] : [].concat(...Object.values(map));
    if (list.indexOf(want) !== -1) return true;
    if (want === 'flac24bit') {
      return list.some(function (q) { return /^(flac24|hires|master|24bit)$/i.test(q); });
    }
    if (want === 'flac') {
      return list.some(function (q) { return /^(flac24bit|flac24|hires|master)$/i.test(q); });
    }
    return false;
  }


  // ============ 上游源 1/2: hyw v1.3.2 | 评分 100.0 | 无损 ============
  runBundled("hyw v1.3.2", function (globalThis) {
/**
 * @name HYWmusic_公益版
 * @version v1.3.2
 * @author Ryn
 * @description qq群：1094095648；965503129
 * 版本类型: 公益版脚本（免费使用）
 * @homepage https://github.com/Macrohard0001/HYWmusic_source
 * @license MIT
 * @updateUrl https://23.254.145.153/api/releases?script=HYWmusic_%E5%85%AC%E7%9B%8A%E7%89%88&scriptType=gongyi&releaseType=lx&version=v1.3.2
 *
 * 支持平台: kw、tx、kg、wy、mg、xm、ytb、bili、qs
 * 支持音质: 128k、320k、flac、flac24bit
 * 生成时间: 2026-12-10T12:16:51.769Z
 *
 * 协议参考：ikun-music-source.js + lxmusic.toside.cn/desktop/custom-source
 *   - MUSIC_QUALITY 每平台独立音质（收敛到规范标准集，高音质可直接请求由服务端解析）
 *   - actions 固定 ['musicUrl']（官方桌面/移动规范：非 local 源仅支持 musicUrl）
 *   - on handler 纯 Promise 风格：({action, source, info}) => Promise
 *   - inited 发送 status:true + sources
 *   - API_BASE 必须注入，禁止回退 localhost
 */

'use strict'

const DEV_ENABLE = false
const UPDATE_ENABLE = true

const { EVENT_NAMES, request, on, send, env, version: LX_VERSION } = globalThis.lx

// ====== 每平台独立音质（参考 ikun） ======
const MUSIC_QUALITY = JSON.parse('{"kw":["128k","320k","flac","flac24bit"],"tx":["128k","320k","flac","flac24bit"],"kg":["128k","320k","flac","flac24bit"],"wy":["128k","320k","flac","flac24bit"],"mg":["128k","320k","flac","flac24bit"],"xm":["128k","320k"],"ytb":["128k","320k"],"bili":["128k","320k"],"qs":["128k","320k","flac"]}')
const MUSIC_SOURCE = Object.keys(MUSIC_QUALITY)

// ====== 运行参数 ======
const API_BASE = 'https://23.254.145.153'
// v1.8.0: 调度服务器白名单 —— API_SERVERS[0]=主调度(API_BASE)，其余为备用；主调度网络级失败自动切换
const API_SERVERS = JSON.parse('["https://23.254.145.153","http://23.254.145.153"]')
const CARD_KEY = '6C1F-53W0-GRKI-EVFG'

// ====== 日志 ======
const log = {
  info: (...args) => { try { console.log('[HYWmusic]', ...args) } catch(e) {} },
  error: (...args) => { try { console.error('[HYWmusic ERROR]', ...args) } catch(e) {} },
  warn: (...args) => { try { console.warn('[HYWmusic WARN]', ...args) } catch(e) {} },
}

// ====== API_BASE 检查：禁止回退 localhost ======
if (!API_BASE || !/^https?:\/\//.test(API_BASE)) {
  log.error('API_BASE 未配置或格式非法: "' + API_BASE + '"，所有请求都将失败')
  log.error('请联系发行版管理员在创建发行版时设置 metadata.apiUrl')
}

// ====== HTTP 请求（严格对齐 ikun：仅 callback 风格 request） ======
const httpFetchOnce = (url, options = { method: 'GET' }) => {
  return new Promise((resolve, reject) => {
    if (!API_BASE || !/^https?:\/\//.test(API_BASE)) {
      return reject(new Error('API_BASE 未配置或格式非法'))
    }
    const headers = {
      ...(options.headers || {}),
      'User-Agent': env ? `lx-music-${env}/${LX_VERSION}` : `lx-music-request/${LX_VERSION || '1.0.0'}`,
    }
    // Node http 拒绝非 Latin1 header 值：中文卡密直传会 ERR_INVALID_CHAR（请求未发出即失败）。
    // v1.8.13: 非 ASCII 卡密以「utf8: 前缀 + encodeURIComponent」编码进头（服务端 decodeCardKeyHeader
    // 解码），纯 ASCII 卡密原样附带；query 始终携带原始卡密（URL 解码天然支持任意字符）。
    if (CARD_KEY) headers['X-Card-Key'] = /^[\x20-\x7E]*$/.test(CARD_KEY) ? CARD_KEY : 'utf8:' + encodeURIComponent(CARD_KEY)
    const reqOptions = { ...options, headers }
    if (!reqOptions.method) reqOptions.method = 'GET'
    // 兼容 LX 沙箱 request 的两种 callback 签名：
    //   2 参数: (err, resp)       — resp.body 包含响应体
    //   3 参数: (err, resp, body) — body 是独立解析的响应体（needle 风格）
    // 部分版本 resp.body 为 undefined，body 在第三个参数；两者都取以兜底
    request(url, reqOptions, (err, resp, body) => {
      if (err) return reject(err)
      const respBody = (resp && resp.body !== undefined && resp.body !== null)
        ? resp.body
        : body
      resolve({
        statusCode: resp ? resp.statusCode : undefined,
        headers: resp ? resp.headers : undefined,
        body: respBody,
      })
    })
  })
}

// ====== v1.8.0: 调度服务器故障切换 —— 仅网络级失败（请求未达/连接错误）切备用，业务错误不重试 ======
let _srvIdx = 0
const srvUrl = (u) => {
  const cur = API_SERVERS[_srvIdx % API_SERVERS.length]
  if (_srvIdx === 0 || !API_BASE || u.indexOf(API_BASE) !== 0) return u
  return cur + u.slice(API_BASE.length)
}
const httpFetch = (url, options) => {
  if (!Array.isArray(API_SERVERS) || API_SERVERS.length <= 1) return httpFetchOnce(srvUrl(url), options)
  return new Promise((resolve, reject) => {
    let tried = 0
    const attempt = () => {
      httpFetchOnce(srvUrl(url), options).then((resp) => {
        // v1.8.52: 业务级故障转移 —— 上游 5xx（节点本地资源缺失，如热票池无该歌曲）
        // 时切换备用调度重试；4xx（鉴权/参数）不切，属客户端侧问题
        const st = resp && resp.statusCode
        if (st >= 500 && tried < API_SERVERS.length - 1) {
          tried++
          _srvIdx = (_srvIdx + 1) % API_SERVERS.length
          log.warn('调度服务器返回 ' + st + '，切换到备用: ' + API_SERVERS[_srvIdx])
          attempt()
          return
        }
        resolve(resp)
      }).catch((e) => {
        tried++
        if (tried >= API_SERVERS.length) { reject(e); return }
        _srvIdx = (_srvIdx + 1) % API_SERVERS.length
        log.warn('调度服务器网络失败，切换到备用: ' + API_SERVERS[_srvIdx])
        attempt()
      })
    }
    attempt()
  })
}

// ====== 超时保护（保留但默认不使用，脚本内部调用） ======
// const withTimeout = (promise, ms) => Promise.race([
//   promise,
//   new Promise((_, reject) => setTimeout(() => reject(new Error('请求超时(' + ms + 'ms)')), ms))
// ])

// ====== v1.7.38 内置直连接口（脚本内直连取链，成功后向服务端回报统计） ======
// 与服务端内置接口同构：{name, platform, url(含{id}/{quality}占位), mode, field, weight, enabled}
// 权重加权随机排序；全部直连失败自动回退服务端聚合链路（原流程语义不变）
const EMBED_APIS = JSON.parse('[]')
const SCRIPT_TAG = 'HYWmusic_公益版@v1.3.2'

const pickEmbedApis = (source) => {
  if (!Array.isArray(EMBED_APIS) || EMBED_APIS.length === 0) return []
  const pool = EMBED_APIS.filter((a) => a && a.enabled !== false && a.platform === source
    && typeof a.url === 'string' && a.url.indexOf('http') === 0)
  const wOf = (a) => { const n = Math.round(Number(a.weight)); return Number.isFinite(n) ? Math.min(999, Math.max(0, n)) : 100 }
  const pos = pool.filter((a) => wOf(a) > 0).map((a) => ({ a, w: wOf(a) }))
  const zero = pool.filter((a) => wOf(a) <= 0)
  const out = []
  while (pos.length > 0) {
    const total = pos.reduce((s, x) => s + x.w, 0)
    let r = Math.random() * total
    let idx = pos.length - 1
    for (let i = 0; i < pos.length; i++) { r -= pos[i].w; if (r <= 0) { idx = i; break } }
    out.push(pos[idx].a)
    pos.splice(idx, 1)
  }
  return out.concat(zero)
}

const getEmbedField = (obj, path) => {
  try {
    return String(path || 'data.url').split('.').reduce((o, k) => (o == null ? o : o[k]), obj)
  } catch (e) { return null }
}

const tryEmbedApi = async (api, songId, quality, songName, singer) => {
  // v1.7.45: 代码级接口 —— 管理员自定义 buildRequest/parseResponse 注入脚本客户端直连执行
  if (api.mode === 'code' && api.code) {
    let fnsC = null
    try {
      fnsC = new Function(api.code + '\n;return { buildRequest: (typeof buildRequest === "function") ? buildRequest : null, parseResponse: (typeof parseResponse === "function") ? parseResponse : null }')()
    } catch (e) { throw new Error('代码级接口加载失败: ' + ((e && e.message) || e)) }
    if (!fnsC || !fnsC.buildRequest) throw new Error('代码级接口缺少 buildRequest')
    const ctxC = { url: api.url || '', params: null, platform: api.platform, songId: String(songId || ''), quality: String(quality || ''), songName: String(songName || ''), singer: String(singer || ''), songname: String(songName || '') }
    const reqC = fnsC.buildRequest(ctxC)
    if (!reqC || !reqC.url || !/^https?:\/\//.test(String(reqC.url))) throw new Error('代码级接口未产出合法请求')
    const respC = await httpFetch(String(reqC.url), { method: reqC.method || 'GET', headers: reqC.headers || {} })
    let jsonC = null
    try { jsonC = JSON.parse((respC && respC.body) || '{}') } catch (e) { jsonC = null }
    if (fnsC.parseResponse) {
      let outC = null
      try { outC = fnsC.parseResponse({ json: jsonC, body: respC && respC.body, statusCode: respC ? Number(respC.statusCode) : 0, headers: respC && respC.headers }) } catch (e) { throw new Error('代码级接口解析失败: ' + ((e && e.message) || e)) }
      const finalC = (outC && (outC.url || outC.musicUrl)) || (typeof outC === 'string' ? outC : '')
      if (!finalC || !/^https?:\/\//.test(String(finalC))) throw new Error('代码级接口未解析出直链')
      return String(finalC)
    }
    const stackC = [jsonC]
    while (stackC.length) {
      const curC = stackC.shift()
      if (typeof curC === 'string' && /^https?:\/\//.test(curC)) return curC
      if (curC && typeof curC === 'object') { for (const k in curC) stackC.push(curC[k]) }
    }
    throw new Error('代码级接口未找到直链')
  }
  // v1.7.38: 音质 token 映射（{q} 占位 + qualityMap；无映射时退回原音质值）
  const qToken = (api.qualityMap && api.qualityMap[String(quality || '').toLowerCase()]) || String(quality || '')
  const url = api.url
    .replace('{id}', encodeURIComponent(String(songId || '')))
    .replace('{quality}', encodeURIComponent(String(quality || '')))
    .replace(/{q}/g, encodeURIComponent(qToken))
  if (!/^https?:\/\//.test(url)) throw new Error('直连接口URL非法')
  const resp = await httpFetch(url, { method: 'GET' })
  if (api.mode === 'direct') {
    // 响应即音频流/302：取最终跳转 URL（客户端未跟随 302 时回退请求 URL 本身）
    const st = resp ? Number(resp.statusCode) : 0
    if (st === 403 || st === 404 || st === 410 || st === 451) throw new Error('直连接口拒绝(' + st + ')')
    const finalUrl = (resp && resp.url)
      || (resp && resp.headers && (resp.headers.location || resp.headers.Location))
      || url
    if (!/^https?:\/\//.test(String(finalUrl))) throw new Error('直连接口未取得直链')
    return String(finalUrl)
  }
  let body = resp && resp.body
  if (typeof body === 'string') {
    try { body = JSON.parse(body) } catch (e) { throw new Error('直连接口返回非 JSON') }
  }
  const out = getEmbedField(body, api.field)
  if (!out || !/^https?:\/\//.test(String(out))) throw new Error('直连接口无直链')
  return String(out)
}

const reportEmbedStats = (source, apiName, quality, songId, ok, errMsg) => {
  // v1.7.42 直连请求明细回报（用户指令：id,platform,quality,是否success 等）——
  // 成功与失败均回报；异步信标不等待不阻塞，任何异常静默（统计通道不影响播放）
  try {
    const q = 'v=' + encodeURIComponent(SCRIPT_TAG)
      + '&platform=' + encodeURIComponent(source)
      + '&s=' + encodeURIComponent(String(apiName || '').slice(0, 60))
      + '&q=' + encodeURIComponent(String(quality || '').slice(0, 20))
      + '&id=' + encodeURIComponent(String(songId || '').slice(0, 80))
      + '&ok=' + (ok === false ? '0' : '1')
      + (errMsg ? '&err=' + encodeURIComponent(String(errMsg).slice(0, 120)) : '')
    request(API_BASE + '/api/music/script-stats?' + q, { method: 'GET', timeout: 4000 }, () => {})
  } catch (e) {}
}

const tryEmbedApis = async (source, songId, quality, songName, singer) => {
  const apis = pickEmbedApis(source)
  for (const api of apis) {
    try {
      const out = await tryEmbedApi(api, songId, quality, songName, singer)
      log.info('内置直连命中[' + (api.name || api.platform) + '] ' + source + ' ' + quality)
      reportEmbedStats(source, api.name || api.platform, quality, songId, true)
      return out
    } catch (e) {
      // v1.7.42 失败同样回报明细（ok=0 + 错误摘要），服务端标记「直连请求」计入日志
      reportEmbedStats(source, api.name || api.platform, quality, songId, false, (e && e.message) || String(e || ''))
    }
  }
  return null
}

// ====== musicInfo 字段收集：透传完整字段 ======
const collectMusicInfoParams = (musicInfo, platform) => {
  if (!musicInfo) return {}
  const params = {}
  const songId = musicInfo.songmid || musicInfo.songId || musicInfo.id || musicInfo.hash
    || musicInfo.rid || musicInfo.musicId || musicInfo.copyrightId || musicInfo.songid || ''
  if (songId) params.songId = songId
  if (musicInfo.songmid) params.songmid = musicInfo.songmid
  if (musicInfo.hash) params.hash = musicInfo.hash

  const fields = ['albumAudioId', 'strMediaMid', 'mediaMid', 'copyrightId', 'rid', 'musicId',
    'albumId', 'albumName', 'albumMid', 'songname', 'songName', 'name', 'singer', 'singers', 'artist',
    'interval', 'duration'] // v1.7.2: 时长透传 —— 服务端真实音质核验（码率估算）依赖 interval/duration
  for (const f of fields) {
    if (musicInfo[f] !== undefined && musicInfo[f] !== null && musicInfo[f] !== '') params[f] = musicInfo[f]
    if (musicInfo.meta && musicInfo.meta[f] !== undefined && musicInfo.meta[f] !== null && musicInfo.meta[f] !== '') params[f] = musicInfo.meta[f]
  }
  params.platform = platform
  params.source = platform  // 兼容 /api/music/info（仅读 source，不读 platform）
  return params
}

// ====== 获取音乐 URL（GET + query 参数，服务端仅支持 GET） ======
const handleGetMusicUrl = async (source, musicInfo, quality) => {
  // v1.7.38: 内置直连接口优先 —— 用户设备直连取链（区域锁类接口仅用户侧可达、
  // 同时减轻服务端转发/等待压力），全部失败再走服务端聚合链路
  const embedSongId = musicInfo
    ? (musicInfo.songmid || musicInfo.songId || musicInfo.id || musicInfo.hash
      || musicInfo.rid || musicInfo.copyrightId || musicInfo.songid || '')
    : ''
  if (embedSongId && EMBED_APIS.length > 0) {
    // v1.7.45: 透传歌名/歌手 —— 代码级接口多为搜索模式（msg=songName），URL 行不受影响
    const embedSingerRaw = musicInfo && musicInfo.singer
    const embedUrl = await tryEmbedApis(source, embedSongId, quality,
      String((musicInfo && (musicInfo.name || musicInfo.songname)) || ''),
      Array.isArray(embedSingerRaw) ? embedSingerRaw.join(',') : String((embedSingerRaw || '')))
    if (embedUrl) return embedUrl
  }
  const params = collectMusicInfoParams(musicInfo, source)
  if (quality) params.quality = quality
  if (CARD_KEY) params.key = CARD_KEY

  const query = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => k + '=' + encodeURIComponent(String(v)))
    .join('&')
  const url = API_BASE + '/api/music/url' + (query ? '?' + query : '')

  const resp = await httpFetch(url, { method: 'GET' })
  let respBody = resp && resp.body
  if (typeof respBody === 'string') {
    try { respBody = JSON.parse(respBody) } catch (e) {
      throw new Error('服务端返回非 JSON 数据')
    }
  }
  if (!respBody || typeof respBody !== 'object') {
    throw new Error('空响应')
  }
  switch (respBody.code) {
    case 200:
      return respBody.url || respBody.data || respBody
    case 401:
    case 403:
      throw new Error(respBody.message || '鉴权失败')
    case 429:
      throw new Error('请求过速')
    case 500:
      throw new Error(respBody.message || '服务器错误')
    default:
      throw new Error(respBody.message || ('未知错误 code=' + respBody.code))
  }
}

// ====== 获取歌词 ======
// v1.8.12: 直链优先 —— 浏览器/客户端直连 GDStudio 歌词接口（不经本站服务器，减轻服务端压力），
// 失败再走服务端 /api/music/info 聚合链路。官方客户端因 actions=['musicUrl'] 不调用本方法
// （见 sources 构建），此处优化仅作用于声明了全 actions 的第三方分支客户端，零回归风险。
const GD_SOURCE_MAP = { wy: 'netease', tx: 'qqmusic', kw: 'kuwo', kg: 'kugou', mg: 'migu' }
const tryDirectLyric = async (source, musicInfo) => {
  const songId = musicInfo ? (musicInfo.songmid || musicInfo.songId || musicInfo.id || musicInfo.rid || musicInfo.copyrightId || musicInfo.songid || '') : ''
  const gd = GD_SOURCE_MAP[source]
  if (!songId || !gd) return null
  try {
    const url = 'https://music-api.gdstudio.xyz/api.php?types=lyric&source=' + encodeURIComponent(gd) + '&id=' + encodeURIComponent(String(songId))
    const resp = await httpFetch(url, { method: 'GET', timeout: 6000 })
    let body = resp && resp.body
    if (typeof body === 'string') { try { body = JSON.parse(body) } catch (e) { body = null } }
    if (body && typeof body.lyric === 'string' && body.lyric.trim()) {
      log.info('歌词直连命中[GD] ' + source)
      return { lyric: body.lyric, tlyric: body.tlyric || null, rlyric: body.romalrc || body.rlyric || null, lxlyric: null }
    }
  } catch (e) { /* 直连失败静默，走服务端兜底 */ }
  return null
}
const handleGetLyric = async (source, musicInfo) => {
  const direct = await tryDirectLyric(source, musicInfo)
  if (direct) return direct
  const params = collectMusicInfoParams(musicInfo, source)
  params.action = 'lyric'
  if (CARD_KEY) params.key = CARD_KEY
  try {
    const query = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => k + '=' + encodeURIComponent(String(v)))
      .join('&')
    const url = API_BASE + '/api/music/info' + (query ? '?' + query : '')
    const resp = await httpFetch(url, { method: 'GET' })
    let respBody = resp && resp.body
    if (typeof respBody === 'string') {
      try { respBody = JSON.parse(respBody) } catch (e) { respBody = null }
    }
    if (!respBody || respBody.code !== 200) return { lyric: '', tlyric: null, rlyric: null, lxlyric: null }
    const data = respBody.data || respBody
    return {
      lyric: data.lyric || '',
      tlyric: data.tlyric || null,
      rlyric: data.rlyric || null,
      lxlyric: data.lxlyric || null,
    }
  } catch (e) {
    return { lyric: '', tlyric: null, rlyric: null, lxlyric: null }
  }
}

// ====== 获取封面 ======
// v1.8.12: 直链优先 —— 客户端直连 GDStudio 封面接口（types=pic），失败再走服务端聚合
const tryDirectPic = async (source, musicInfo) => {
  const songId = musicInfo ? (musicInfo.songmid || musicInfo.songId || musicInfo.id || musicInfo.rid || musicInfo.copyrightId || musicInfo.songid || '') : ''
  const gd = GD_SOURCE_MAP[source]
  if (!songId || !gd) return ''
  try {
    const url = 'https://music-api.gdstudio.xyz/api.php?types=pic&source=' + encodeURIComponent(gd) + '&id=' + encodeURIComponent(String(songId)) + '&size=500'
    const resp = await httpFetch(url, { method: 'GET', timeout: 6000 })
    let body = resp && resp.body
    if (typeof body === 'string') { try { body = JSON.parse(body) } catch (e) { body = null } }
    const pic = body && (body.url || body.pic)
    if (pic && /^https?:\/\//.test(String(pic))) {
      log.info('封面直连命中[GD] ' + source)
      return String(pic)
    }
  } catch (e) { /* 直连失败静默，走服务端兜底 */ }
  return ''
}
const handleGetPic = async (source, musicInfo) => {
  const direct = await tryDirectPic(source, musicInfo)
  if (direct) return direct
  const params = collectMusicInfoParams(musicInfo, source)
  params.action = 'pic'
  if (CARD_KEY) params.key = CARD_KEY
  try {
    const query = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => k + '=' + encodeURIComponent(String(v)))
      .join('&')
    const url = API_BASE + '/api/music/info' + (query ? '?' + query : '')
    const resp = await httpFetch(url, { method: 'GET' })
    let respBody = resp && resp.body
    if (typeof respBody === 'string') {
      try { respBody = JSON.parse(respBody) } catch (e) { return '' }
    }
    if (!respBody || respBody.code !== 200) return ''
    const data = respBody.data || respBody
    return data.pic || data.url || ''
  } catch (e) { return '' }
}

// ====== on request（严格对齐 ikun：纯 Promise 风格，无 withTimeout） ======
on(EVENT_NAMES.request, ({ action, source, info }) => {
  switch (action) {
    case 'musicUrl':
      return handleGetMusicUrl(source, info.musicInfo, info.type)
    case 'lyric':
      return handleGetLyric(source, info.musicInfo)
    case 'pic':
      return handleGetPic(source, info.musicInfo)
    default:
      return Promise.reject('action not support: ' + action)
  }
})

// ====== 构建 sources（每平台独立 qualitys，参考 ikun） ======
// v1.5.16：actions 固定 ['musicUrl'] —— 官方桌面/移动规范均规定非 local 源仅支持
// musicUrl；声明 lyric/pic 会被官方客户端过滤，且可能导致严格第三方客户端初始化失败。
const musicSources = {}
MUSIC_SOURCE.forEach((item) => {
  musicSources[item] = {
    name: item,
    type: 'music',
    actions: ['musicUrl'],
    qualitys: MUSIC_QUALITY[item],
  }
})

// ====== 发送 inited（参考 ikun：status: true + openDevTools） ======
send(EVENT_NAMES.inited, {
  status: true,
  openDevTools: DEV_ENABLE,
  sources: musicSources,
})

// ====== 更新检查（v1.3.5+：inited 后异步调用，发现新版本发 updateAlert） ======
const SCRIPT_VERSION = 'v1.3.2'
const UPDATE_URL = 'https://23.254.145.153/api/releases?script=HYWmusic_%E5%85%AC%E7%9B%8A%E7%89%88&scriptType=gongyi&releaseType=lx&version=' + SCRIPT_VERSION

const parseVer = (s) => {
  const m = String(s || '').match(/\d+(?:\.\d+)+/)
  if (!m) return null
  return m[0].split('.').map((n) => parseInt(n, 10))
}

const cmpVer = (a, b) => {
  const va = parseVer(a)
  const vb = parseVer(b)
  if (!va || !vb) return 0
  const len = Math.max(va.length, vb.length)
  for (let i = 0; i < len; i++) {
    const x = va[i] || 0
    const y = vb[i] || 0
    if (x > y) return 1
    if (x < y) return -1
  }
  return 0
}

const checkUpdate = async () => {
  try {
    if (!UPDATE_ENABLE) return
    log.info('检查更新: ' + UPDATE_URL)
    // v1.4.14 修复：httpFetch resolve 的是 { statusCode, headers, body } 包装对象，
    // 旧模板误将包装对象整体 JSON.parse（等价于 parse "[object Object]"），
    // 必然抛 SyntaxError 静默 return —— 导致所有脚本更新检查永远失效、
    // 用户端永远收不到新版本提示（旧脚本用户长期滞留旧版）。
    const resp = await httpFetch(UPDATE_URL, { method: 'GET' })
    if (!resp || resp.statusCode !== 200) return
    let respBody = resp.body
    if (typeof respBody === 'string') {
      try { respBody = JSON.parse(respBody) } catch (e) { return }
    }
    if (!respBody || typeof respBody !== 'object') return
    if (respBody.code !== 200 || !respBody.data || !respBody.data.version) return
    const latestVersion = respBody.data.version
    if (cmpVer(latestVersion, SCRIPT_VERSION) > 0) {
      // 服务端返回相对路径，需补全为绝对 URL
      const absUrl = respBody.data.url && String(respBody.data.url).indexOf('http') === 0
        ? respBody.data.url
        : API_BASE + (respBody.data.url || '')
      log.info('发现新版本 ' + latestVersion + ' -> ' + absUrl)
      send(EVENT_NAMES.updateAlert, {
        log: respBody.data.updateLog || ('发现新版本 ' + latestVersion),
        updateUrl: absUrl,
      })
    } else {
      log.info('当前已是最新版本: ' + SCRIPT_VERSION)
    }
  } catch (e) {
    log.warn('更新检查失败: ' + (e && e.message))
  }
}

// 异步调用（不阻塞 inited；失败静默，不影响正常音源功能）
checkUpdate()

  }, {"kw": ["128k", "320k", "flac", "flac24bit"], "tx": ["128k", "320k", "flac", "flac24bit"], "kg": ["128k", "320k", "flac", "flac24bit"], "wy": ["128k", "320k", "flac", "flac24bit"], "mg": ["128k", "320k", "flac", "flac24bit"], "xm": ["128k", "320k"], "ytb": ["128k", "320k"], "bili": ["128k", "320k"], "qs": ["128k", "320k", "flac"]});


  // ============ 上游源 2/2: suyin v1 | 评分 92.8 | 无损 ============
  runBundled("suyin v1", function (globalThis) {
/*!
 * @name 溯音音源
 * @description 集成QQ、网易、酷我、咪咕音乐平台 ，QQ群1078955749
 * @version v1
 * @author 竹佀
 */

const { EVENT_NAMES, request, on, send } = globalThis.lx

// ========== 全局配置 ==========
let QQ_API_KEY = 'oiapi-ef6133b7-ac2f-dc7d-878c-d3e207a82575'

// ========== 缓存配置 ==========
const cache = new Map()
const CACHE_TTL = 300000 // 5分钟缓存

// ========== QQ音乐配置 ==========
const QQ_QUALITY_MAP = {
    '128k': { br: 7, format: 'mp3' },
    '320k': { br: 5, format: 'mp3' },
    'flac': { br: 4, format: 'flac' },
    'hires': { br: 3, format: 'flac' },
    'atmos': { br: 2, format: 'flac' },
    'master': { br: 1, format: 'flac' }
}

// ========== 主事件处理器 ==========
on(EVENT_NAMES.request, async ({ action, source, info }) => {
    try {
        switch (action) {
            case 'musicUrl':
                return await handleMusicUrl(source, info)
            case 'search':
                return await handleSearch(source, info)
            default:
                throw new Error('不支持的操作')
        }
    } catch (error) {
        console.error(`[溯音音源] ${source} ${action} 错误:`, error.message)
        throw error
    }
})

// ========== 获取音乐URL ==========
async function handleMusicUrl(source, info) {
    if (!info?.musicInfo) throw new Error('需要歌曲信息')
    
    const musicInfo = info.musicInfo
    const quality = info.type || '128k'
    
    switch (source) {
        case 'tx':
            return await getQqMusicUrl(musicInfo, quality)
        case 'wy':
            return await getWyMusicUrl(musicInfo)
        case 'kw':
            return await getKwMusicUrl(musicInfo, quality)
        case 'mg':
            return await getMgMusicUrl(musicInfo)
        default:
            throw new Error('不支持的平台')
    }
}

// ========== QQ音乐模块 ==========
async function getQqMusicUrl(musicInfo, quality) {
    if (!QQ_API_KEY) throw new Error('请先配置QQ音乐API Key')
    
    const songId = getQqSongId(musicInfo)
    if (!songId) throw new Error('歌曲缺少ID信息')
    
    const qualityConfig = QQ_QUALITY_MAP[quality] || QQ_QUALITY_MAP['128k']
    
    try {
        const params = {
            key: QQ_API_KEY,
            type: 'json',
            br: qualityConfig.br,
            n: 1
        }
        
        if (songId.type === 'mid') {
            params.mid = songId.value
        } else {
            params.songid = songId.value
        }
        
        const data = await sendRequest('https://oiapi.net/api/QQ_Music', params)
        return extractQqAudioUrl(data)
    } catch (error) {
        return await tryQqQualityFallback(songId, qualityConfig.br)
    }
}

function getQqSongId(musicInfo) {
    const mid = musicInfo.meta?.qq?.mid || 
               musicInfo.meta?.mid || 
               musicInfo.songmid ||
               (musicInfo.id && typeof musicInfo.id === 'string' && !/^\d+$/.test(musicInfo.id) ? musicInfo.id : null)
    
    if (mid) return { type: 'mid', value: mid }
    
    const songid = musicInfo.meta?.qq?.songid || 
                  musicInfo.meta?.songid || 
                  (musicInfo.id && /^\d+$/.test(musicInfo.id) ? parseInt(musicInfo.id) : null)
    
    if (songid) return { type: 'songid', value: songid }
    
    return null
}

function extractQqAudioUrl(data) {
    if (data?.music) return data.music
    if (data?.url) return data.url
    if (data?.message) {
        const match = data.message.match(/音频链接：(.+?)(?:\n|$)/)
        if (match && match[1]) return match[1]
    }
    throw new Error('未找到音频链接')
}

async function tryQqQualityFallback(songId, originalBr) {
    const brValues = [1, 2, 3, 4, 5, 7]
    
    for (const br of brValues) {
        if (br === originalBr) continue
        
        try {
            const params = {
                key: QQ_API_KEY,
                type: 'json',
                br: br,
                n: 1
            }
            
            if (songId.type === 'mid') {
                params.mid = songId.value
            } else {
                params.songid = songId.value
            }
            
            const data = await sendRequest('https://oiapi.net/api/QQ_Music', params)
            return extractQqAudioUrl(data)
        } catch (error) {
            continue
        }
    }
    
    throw new Error('所有音质尝试均失败')
}

// ========== 网易云音乐模块 ==========
async function getWyMusicUrl(musicInfo) {
    const songId = musicInfo.songmid || musicInfo.id
    if (!songId) throw new Error('缺少ID')
    
    const data = await sendRequest(`https://oiapi.net/api/Music_163?id=${songId}`)
    
    if (data.code === 0 && data.data) {
        const song = Array.isArray(data.data) ? data.data[0] : data.data
        if (song.url) return song.url
    }
    throw new Error('获取失败')
}

// ========== 酷我音乐模块 ==========
const KW_QUALITY_MAP = {
    'flac': 1,   // 无损
    '320k': 2,   // 高品质
    '128k': 3    // 标准
}

async function getKwMusicUrl(musicInfo, quality) {
    if (!musicInfo.name) throw new Error('需要歌曲名')
    
    const cacheKey = `kw_${musicInfo.name}_${musicInfo.albumName || ''}_${musicInfo.singer || ''}_${quality}`
    if (cache.has(cacheKey)) {
        const cached = cache.get(cacheKey)
        if (Date.now() - cached.timestamp < CACHE_TTL) {
            return cached.url
        }
    }
    
    const br = KW_QUALITY_MAP[quality] || 3
    const searchPriority = getSearchPriority(musicInfo)
    
    for (const term of searchPriority) {
        try {
            console.log(`[溯音音源-酷我] 尝试搜索: ${term.keyword} (严格: ${term.strict}) 音质: ${quality}`)
            const url = await fetchKwAudio(term.keyword, br, term.strict ? musicInfo : null)
            if (url) {
                cache.set(cacheKey, { url, timestamp: Date.now() })
                return url
            }
        } catch (error) {
            console.log(`[溯音音源-酷我] 搜索失败: ${term.keyword} - ${error.message}`)
        }
    }
    
    throw new Error('无法获取音频链接')
}

async function fetchKwAudio(keyword, br, checkInfo = null) {
    const data = await sendRequest('https://oiapi.net/api/Kuwo', {
        msg: keyword,
        n: 1,
        br: br
    })
    
    if (data.data?.url) {
        if (checkInfo && !checkKwMatch(data, checkInfo)) {
            throw new Error('歌曲信息不匹配')
        }
        return data.data.url
    }
    
    if (data.message) {
        const match = data.message.match(/音乐链接：(\S+)/)
        if (match) {
            if (checkInfo) {
                const songInfo = parseKwFromMessage(data.message)
                if (songInfo && !checkKwMatch(songInfo, checkInfo)) {
                    throw new Error('歌曲信息不匹配')
                }
            }
            return match[1]
        }
    }
    
    throw new Error('未找到链接')
}

function checkKwMatch(apiData, musicInfo) {
    const apiTitle = (apiData.song || apiData.data?.song || '').toLowerCase()
    const apiArtist = (apiData.singer || apiData.data?.singer || '').toLowerCase()
    const apiAlbum = (apiData.album || apiData.data?.album || '').toLowerCase()
    
    const songName = (musicInfo.name || '').toLowerCase()
    const singer = (musicInfo.singer || '').toLowerCase()
    const album = ((musicInfo.albumName || musicInfo.album) || '').toLowerCase()
    
    if (!apiTitle.includes(songName) && !songName.includes(apiTitle)) {
        return false
    }
    
    if (album && apiAlbum && !apiAlbum.includes(album) && !album.includes(apiAlbum)) {
        return false
    }
    
    if (singer && apiArtist && !apiArtist.includes(singer) && !singer.includes(apiArtist)) {
        return false
    }
    
    return true
}

function parseKwFromMessage(message) {
    if (!message) return null
    
    const lines = message.split('\n')
    const result = {}
    
    for (const line of lines) {
        if (line.includes('歌名：')) {
            result.song = line.replace('歌名：', '').trim()
        } else if (line.includes('歌手：')) {
            result.singer = line.replace('歌手：', '').trim()
        } else if (line.includes('专辑：')) {
            result.album = line.replace('专辑：', '').trim()
        }
    }
    
    return result.song ? result : null
}

// ========== 咪咕音乐模块 ==========
async function getMgMusicUrl(musicInfo) {
    if (!musicInfo.name) throw new Error('需要歌曲名称')
    
    const cacheKey = `mg_${musicInfo.name}_${musicInfo.albumName || ''}_${musicInfo.singer || ''}`
    if (cache.has(cacheKey)) {
        const cached = cache.get(cacheKey)
        if (Date.now() - cached.timestamp < CACHE_TTL) {
            return cached.url
        }
    }
    
    const searchPriority = getSearchPriority(musicInfo)
    
    for (const term of searchPriority) {
        try {
            console.log(`[溯音音源-咪咕] 尝试搜索: ${term.keyword} (严格: ${term.strict})`)
            const data = await sendRequest('https://api.xcvts.cn/api/music/migu', {
                gm: term.keyword,
                n: 1,
                num: 1,
                type: 'json'
            })
            
            if (data.code === 200 && data.music_url) {
                if (term.strict && !checkMgMatch(data, musicInfo)) {
                    console.log(`[溯音音源-咪咕] 信息不匹配: ${data.title} vs ${musicInfo.name}`)
                    throw new Error('歌曲信息不匹配')
                }
                
                cache.set(cacheKey, { url: data.music_url, timestamp: Date.now() })
                return data.music_url
            }
        } catch (error) {
            console.log(`[溯音音源-咪咕] 搜索失败: ${term.keyword} - ${error.message}`)
        }
    }
    
    throw new Error('未找到咪咕音乐链接')
}

function checkMgMatch(apiData, musicInfo) {
    const apiTitle = (apiData.title || '').toLowerCase()
    const apiArtist = (apiData.artist || '').toLowerCase()
    const apiAlbum = (apiData.album || '').toLowerCase()
    
    const songName = (musicInfo.name || '').toLowerCase()
    const singer = (musicInfo.singer || '').toLowerCase()
    const album = ((musicInfo.albumName || musicInfo.album) || '').toLowerCase()
    
    if (!apiTitle.includes(songName) && !songName.includes(apiTitle)) {
        return false
    }
    
    if (album && apiAlbum && !apiAlbum.includes(album) && !album.includes(apiAlbum)) {
        return false
    }
    
    if (singer && apiArtist && !apiArtist.includes(singer) && !singer.includes(apiArtist)) {
        return false
    }
    
    return true
}

// ========== 搜索功能 ==========
async function handleSearch(source, info) {
    if (!info?.keyword) throw new Error('需要搜索关键词')
    
    const keyword = info.keyword.trim()
    const page = info.page || 1
    const limit = Math.min(info.limit || 20, 30)
    
    switch (source) {
        case 'kw':
            return await searchKwMusic(keyword, page, limit)
        case 'mg':
            return await searchMgMusic(keyword, page, limit)
        default:
            throw new Error('该平台不支持搜索')
    }
}

async function searchKwMusic(keyword, page, limit) {
    const results = []
    const maxPages = Math.ceil(limit / 5)
    
    for (let i = page; i <= maxPages && results.length < limit; i++) {
        try {
            const data = await sendRequest('https://oiapi.net/api/Kuwo', {
                msg: keyword,
                n: i
            })
            
            const song = parseKwSong(data)
            if (song) {
                results.push(song)
            }
        } catch {}
    }
    
    if (results.length === 0) throw new Error('未找到相关歌曲')
    return results
}

async function searchMgMusic(keyword, page, limit) {
    const results = []
    
    for (let i = page; i <= page + 2 && results.length < limit; i++) {
        try {
            const data = await sendRequest('https://api.xcvts.cn/api/music/migu', {
                gm: keyword,
                n: i,
                num: 1,
                type: 'json'
            })
            
            if (data.code === 200) {
                results.push({
                    name: data.title || keyword,
                    singer: data.artist || '',
                    albumName: data.album || '',
                    id: `mg_${Date.now()}_${Math.random().toString(36).slice(2)}`,
                    source: 'mg',
                    interval: data.duration || '00:00'
                })
            }
        } catch {}
    }
    
    if (results.length === 0) throw new Error('未找到相关歌曲')
    return results
}

// ========== 核心工具函数 ==========
function getSearchPriority(musicInfo) {
    const priority = []
    
    // 第一优先级：歌名 + 专辑
    if (musicInfo.albumName || musicInfo.album) {
        const album = musicInfo.albumName || musicInfo.album
        const keyword = cleanText(musicInfo.name + album)
        if (keyword) {
            priority.push({
                keyword: keyword,
                strict: true,
                type: 'name+album'
            })
        }
    }
    
    // 第二优先级：歌名 + 歌手
    if (musicInfo.singer) {
        const keyword = cleanText(musicInfo.name + musicInfo.singer)
        if (keyword) {
            priority.push({
                keyword: keyword,
                strict: true,
                type: 'name+singer'
            })
        }
    }
    
    // 第三优先级：仅歌名
    const keyword = cleanText(musicInfo.name)
    if (keyword) {
        priority.push({
            keyword: keyword,
            strict: false,
            type: 'name'
        })
    }
    
    return priority
}

function parseKwSong(data) {
    const songInfo = data.data || data
    if (!songInfo?.song) {
        if (data.message) {
            const parsed = parseKwFromMessage(data.message)
            if (parsed?.song) {
                songInfo.song = parsed.song
                songInfo.singer = parsed.singer
                songInfo.album = parsed.album
            }
        }
    }
    
    if (!songInfo?.song) return null
    
    const duration = parseInt(songInfo.time) || 0
    const minutes = Math.floor(duration / 60)
    const seconds = duration % 60
    
    return {
        name: songInfo.song,
        singer: songInfo.singer || '',
        albumName: songInfo.album || '',
        id: songInfo.rid || `kw_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
        source: 'kw',
        interval: `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`,
        meta: {
            picture: songInfo.picture || ''
        }
    }
}

function sendRequest(baseUrl, params = {}) {
    return new Promise((resolve, reject) => {
        const query = Object.keys(params)
            .map(k => `${k}=${encodeURIComponent(params[k])}`)
            .join('&')
        const url = `${baseUrl}${query ? '?' + query : ''}`
        
        request(url, {
            method: 'GET',
            timeout: 8000
        }, (err, resp) => {
            if (err) {
                reject(new Error(`请求失败: ${err.message}`))
                return
            }
            
            try {
                const data = typeof resp.body === 'string' ? JSON.parse(resp.body) : resp.body
                resolve(data)
            } catch (e) {
                reject(new Error('响应格式错误'))
            }
        })
    })
}

function cleanText(text) {
    if (!text) return ''
    return text
        .replace(/\(\s*Live\s*\)/gi, '')
        .replace(/\([^)]*\)/g, '')
        .replace(/\s+/g, '')
        .replace(/[^\w\u4e00-\u9fa5]/g, '')
        .trim()
}

// ========== 配置界面 ==========
on(EVENT_NAMES.showConfigView, () => {
    const view = {
        title: '溯音音源配置',
        width: 450,
        height: 200,
        config: [{
            key: 'qq_api_key',
            type: 'input',
            title: 'QQ音乐API Key',
            placeholder: '输入oiapi密钥',
            value: QQ_API_KEY,
            description: '用于获取QQ音乐的高品质音源'
        }],
        onSave: (config) => {
            QQ_API_KEY = config.qq_api_key.trim()
            return {
                result: true,
                message: QQ_API_KEY ? '密钥已保存' : '密钥已清空'
            }
        }
    }
    
    send(EVENT_NAMES.showConfigView, view)
})

// ========== 初始化 ==========
const registeredSources = {
    tx: {
        name: 'QQ音乐',
        type: 'music',
        actions: ['musicUrl'],
        qualitys: Object.keys(QQ_QUALITY_MAP),
        features: ['idOnly'],
        defaultQuality: '128k'
    },
    wy: {
        name: '网易云音乐',
        type: 'music',
        actions: ['musicUrl'],
        qualitys: ['128k', '320k', 'flac']
    },
    kw: {
        name: '酷我音乐',
        type: 'music',
        actions: ['musicUrl', 'search'],
        qualitys: ['128k', '320k', 'flac'],
        supportSearchSuggestions: true
    },
    mg: {
        name: '咪咕音乐',
        type: 'music',
        actions: ['musicUrl', 'search'],
        qualitys: ['128k', '320k'],
        supportSearchSuggestions: false
    }
}

send(EVENT_NAMES.inited, {
    openDevTools: false,
    sources: registeredSources
})

console.log('[溯音音源] v1 已加载 - 支持QQ、网易、酷我、咪咕音乐')
  }, {"tx": ["128k", "320k", "flac", "hires", "atmos", "master"], "wy": ["128k", "320k", "flac"], "kw": ["128k", "320k", "flac"], "mg": ["128k", "320k"]});


  // 注册统一请求入口：按目标音质优先路由，失败自动切换下一个
  rawLx.on(EV.request, function (payload) {
    const want = payload && payload.info && payload.info.type;
    const source = payload && payload.source;
    let list = handlers.slice();
    if (want) {
      list.sort(function (a, b) {
        return (supportsQuality(b, source, want) ? 1 : 0) - (supportsQuality(a, source, want) ? 1 : 0);
      });
      const capable = list.filter(function (h) { return supportsQuality(h, source, want); });
      if (capable.length) list = capable;
    }
    let chain = Promise.reject(new Error('no available upstream source'));
    for (let i = 0; i < list.length; i++) {
      const entry = list[i];
      chain = chain.catch(function () {
        return Promise.resolve().then(function () {
          return entry.fn(payload);
        });
      });
    }
    return chain;
  });

  rawLx.send(EV.inited, {
    openDevTools: false,
    sources: mergedSources
  });

  // 超过阈值未刷新时主动提醒（自愈任务正常情况下会自动更新本文件）
  const BUILT_AT = 1798075841089;
  const ALERT_AFTER_MS = 24 * 3600 * 1000;
  try {
    if (typeof Date !== 'undefined' && Date.now() - BUILT_AT > ALERT_AFTER_MS) {
      rawLx.send(EV.updateAlert, {
        log: '自愈聚合音源已有超过 24 小时未刷新，建议运行 keeper.py 或检查 GitHub Actions 自动更新任务。\n当前加载失败的上游源：' + (loadErrors.join('; ') || '无'),
        updateUrl: "https://raw.githubusercontent.com/wuhui8201/lx-music-autosource/main/custom-source.js"
      });
    }
  } catch (e) {}
})();
