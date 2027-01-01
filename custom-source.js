/**
 * @name         自愈聚合音源
 * @description 无损优先·自动优选主备源·多线路容错·定时自愈更新（只读沙箱兼容版）
 * @version      2027.01.01.2344-r3
 * @author       lx-music-autosource
 * @homepage     https://raw.githubusercontent.com/wuhui8201/lx-music-autosource/main/custom-source.js
 * @generated    2027-01-02T07:44:07+08:00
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


  // ============ 上游源 2/2: xinghai v3.2.23 | 评分 100.0 | 无损 ============
  runBundled("xinghai v3.2.23", function (globalThis) {
/*!
 * @name         星海音乐源
 * @description  GDAPI | 聚合 | ChKSz API | 全平台支持 24bit FLAC；QQ 音源部分时段不可用（会尽量维持）｜建议与反馈：https://yy.kxwa.top/survey.php?k=192ee708d4721bc9077f8f1738296c1b
 * @version      v3.2.23
 * @author       万去了了 / 科学大魔王
 * @homepage     https://zddyr.top/
 * @see          http://gc.kxwa.top/
 * @lastUpdate   2026-12-07
 * @update       旧域名已被注册局封禁（原因不详，暂未收到邮件通知），必须更新到本版才能继续使用；如仍失败请加 QQ 群 1137764231
 * @qqgroup      1137764231（星海音乐 & 科网技术交流群）
 * @license      仅供学习交流，请支持正版
 */

const { EVENT_NAMES, request, on, send, env } = globalThis.lx;

// ==================== 用户配置区域 ====================
const KW_DECRYPT_PROXY = {
    url: '',
    allowEncryptedLossless: false,
    urlParamName: 'url',
    ekeyParamName: 'ekey',
};

const CHKSZ_CONFIG = {
    apikey: '',
    enableNetease: true,
    enableQQ: true,
};

// 卡密：预留（暂不启用）
const LICENSE_CONFIG = {
    code: '',
};
// ====================================================

const URL_CONFIG = {
    domains: {
        primary: 'yy.kxwa.top',         // 主 API（旧域名被注册局封禁，统一走这个）
        middle:  'yy.kxwa.top',         // 兼容字段：与主域名一致（不再使用旧域名）
        backup:  'yy.kxwa.top',         // 备用：与主一致
        gdStudio: 'music-api.gdstudio.xyz',
        chkszNew: 'api.chksz.com'
    },
    paths: {
        backend: '/lx/api/',
        version: '/lx/versionh2.php',
        update: '/lx/vers.php',
        ip: '/ip.php',
        gdApi: '/api.php',
        chkszNetease: '/api/163_music',
        chkszQQ: '/api/qq_music'
    },
    gdParams: 'use_xbridge3=true&loader_name=forest&need_sec_link=1&sec_link_scene=im&theme=light'
};

const buildUrl = (domainKey, pathKey, extraQuery = '') => {
    const domain = URL_CONFIG.domains[domainKey];
    const path = URL_CONFIG.paths[pathKey];
    if (!domain || !path) throw new Error(`URL配置错误: ${domainKey} / ${pathKey}`);
    let url = `https://${domain}${path}`;
    if (extraQuery) {
        if (extraQuery.startsWith('&') && !path.includes('?')) {
            url += '?' + extraQuery.substring(1);
        } else {
            url += extraQuery;
        }
    }
    return url;
};

// 主域名在部分地区会被 DNS 污染/拦截：网络失败或 5xx 时自动切到备用域名重试一次。
// 只作用于主 API 域名的请求，第三方接口（GD / ChkSz）不受影响。
// 自有 API 域名：统一走 yy.kxwa.top（旧域名已被注册局封禁，回退列表自动去重）
// 触发条件：网络错误 / 无响应 / 5xx；第三方接口（GD / ChkSz）不参与。
const API_HOSTS = Array.from(new Set([
    URL_CONFIG.domains.primary,
    URL_CONFIG.domains.middle,
    URL_CONFIG.domains.backup,
]));

/** 按 URL 当前所在级别，生成「本级 + 后面所有兜底级别」的尝试序列 */
const fallbackChain = (url) => {
    const idx = API_HOSTS.findIndex((h) => h && url.includes(h));
    if (idx < 0) return [url];
    const host = API_HOSTS[idx];
    return API_HOSTS.slice(idx).map((h) => url.replace(host, h));
};

const requestWithFallback = (url, options, callback) => {
    const chain = [...new Set(fallbackChain(url))].filter(Boolean);
    if (chain.length <= 1) return request(url, options, callback);
    const tryAt = (i) => {
        request(chain[i], options, (err, resp) => {
            const failed = !!err || !resp ||
                (typeof resp.statusCode === 'number' && resp.statusCode >= 500);
            if (!failed || i + 1 >= chain.length) return callback(err, resp);
            tryAt(i + 1);
        });
    };
    tryAt(0);
};

const SCRIPT_VERSION = 'v3.2.23';
const SCRIPT_NAME = 'XingHaiMusicSource';
const SOURCE_MAP = { tx: 'qq', mg: 'migu', kw: 'kw', kg: 'kg', qs: 'qs' };
const PLATFORM_NAMES = { wy: '网易云音乐', tx: 'QQ音乐', kw: '酷我音乐', kg: '酷狗音乐', mg: '咪咕音乐', qs: '汽水音乐' };
const MUSIC_QUALITIES = {
    wy: ['128k','320k','flac','hires','atmos','master'],
    tx: ['128k','192k','320k','flac','hires','atmos','atmos_plus','master'],
    // 上游没有真母带：master / hires 与 flac 拿到的是同一个文件（16bit/44.1kHz），
    // 有全景声资源的曲子还会给 4 声道有损 Ogg，兼容性反而更差。最高只留无损。
    kw: ['128k','320k','flac'],
    kg: ['128k','320k','flac','hires','atmos','master'],
    mg: ['128k','320k','flac'],
    qs: ['128k','320k','flac','spatial','hires']
};

const CHKSZ_NETEASE_LEVEL_MAP = {
    '128k': 'standard', '320k': 'exhigh', 'flac': 'lossless',
    'hires': 'hires', 'atmos': 'jymaster', 'master': 'jymaster'
};

const CHKSZ_QQ_SIZE_MAP = {
    '128k': '128k', '192k': '320k', '320k': '320k',
    'flac': 'flac', 'hires': 'hires',
    'atmos': 'master', 'atmos_plus': 'master', 'master': 'master'
};

const GD_BR_MAP = { '128k':'128', '320k':'320', 'flac':'740', 'hires':'999' };
const GD_SUPPORTED_QUALITIES = new Set(['128k','320k','flac','hires']);

const TOKEN_TTL = 4 * 60 * 1000;   // 服务端有效期 5 分钟，本地提前 1 分钟换新，避开边界过期

let userIp = null;
let userToken = '';
let tokenTimestamp = 0;
let clientHeader = '';
let deviceId = '';
let availablePlatforms = [];
const extraCache = new Map();

// -------------------- 工具函数 --------------------
function isBuffer(obj) {
    return obj && typeof obj === 'object' &&
        ((typeof Buffer !== 'undefined' && Buffer.isBuffer(obj)) ||
        (typeof obj.constructor === 'function' && obj.constructor.name === 'Buffer'));
}

function safeParseBody(body) {
    if (typeof body === 'string') {
        const trimmed = body.trim();
        if (/^[{["]/.test(trimmed)) { try { return JSON.parse(trimmed); } catch (e) {} }
        return body;
    }
    if (typeof body === 'object' && body !== null) {
        try { if (typeof body.toString === 'function' && body.toString() !== '[object Object]') body = body.toString('utf-8'); } catch (e) {}
        if (typeof body === 'object' && !isBuffer(body)) return body;
    }
    try {
        if (isBuffer(body)) {
            if (globalThis.lx?.utils?.buffer?.bufToString) body = globalThis.lx.utils.buffer.bufToString(body, 'utf-8');
            else if (typeof Buffer !== 'undefined') body = Buffer.from(body).toString('utf-8');
            else body = String(body);
        }
    } catch (e) {}
    if (typeof body === 'string') {
        const trimmed = body.trim();
        if (/^[{["]/.test(trimmed)) { try { return JSON.parse(trimmed); } catch (e) {} }
    }
    return body;
}

function safeBase64Encode(str) {
    try {
        if (globalThis.lx?.utils?.buffer?.from) {
            const buf = globalThis.lx.utils.buffer.from(str, 'utf-8');
            return globalThis.lx.utils.buffer.bufToString(buf, 'base64');
        }
        if (typeof Buffer !== 'undefined') return Buffer.from(str, 'utf-8').toString('base64');
        return btoa(unescape(encodeURIComponent(str)));
    } catch (e) {
        return str;
    }
}

function simpleGetQueryParam(url, key) {
    if (typeof url !== 'string' || !url) return null;
    const qIdx = url.indexOf('?');
    if (qIdx < 0) return null;
    let query = url.substring(qIdx + 1);
    const hashIdx = query.indexOf('#');
    if (hashIdx >= 0) query = query.substring(0, hashIdx);
    const pairs = query.split('&');
    for (const p of pairs) {
        const eq = p.indexOf('=');
        if (eq < 0) continue;
        if (p.substring(0, eq) === key) {
            try { return decodeURIComponent(p.substring(eq + 1)); } catch (e) { return p.substring(eq + 1); }
        }
    }
    return null;
}

function generateDeviceId() {
    return 'lx-online-' + Math.random().toString(36).substring(2, 8) + Date.now().toString(36).slice(-4);
}

function buildClientHeader() {
    let deviceType = 'unknown';
    try {
        const p = (env?.platform || '').toLowerCase();
        if (p.includes('android')) deviceType = 'Android';
        else if (p.includes('ios')) deviceType = 'iOS';
        else if (p.includes('win')) deviceType = 'Windows';
        else if (p.includes('mac')) deviceType = 'macOS';
        else if (p.includes('linux')) deviceType = 'Linux';
    } catch (e) {}
    return `${SCRIPT_NAME}/${SCRIPT_VERSION} (${deviceType})`;
}

// 令牌只能由服务器签发（/lx/api/token.php）。
// 以前是本地拼一段 base64 就当令牌，服务端从 2026-11 起不再承认这种自签令牌，
// 必须拿服务器用私有密钥签出的 xh3. 令牌，否则一律 403。
let tokenPromise = null;

function fetchServerToken() {
    if (!deviceId) deviceId = generateDeviceId();
    const url = `${buildUrl('primary', 'backend')}token.php?device_id=${encodeURIComponent(deviceId)}`;
    return new Promise((resolve) => {
        requestWithFallback(url, {
            method: 'GET',
            timeout: 6000,
            headers: { 'User-Agent': 'lx-music', 'X-Client': clientHeader || 'LX-Music-Mobile' }
        }, (err, resp) => {
            if (err) return resolve('');
            try {
                const b = safeParseBody(resp.body);
                const tk = b && b.data && b.data.token;
                resolve(typeof tk === 'string' ? tk : '');
            } catch (e) { resolve(''); }
        });
    });
}

async function ensureTokenFresh(force = false) {
    if (!force && userToken && (Date.now() - tokenTimestamp) <= TOKEN_TTL) return;
    if (!tokenPromise) tokenPromise = fetchServerToken();
    let tk = '';
    try { tk = await tokenPromise; } catch (e) { tk = ''; }
    tokenPromise = null;
    if (tk) {
        userToken = tk;
        tokenTimestamp = Date.now();
    }
}

// 服务端判定令牌不可用（过期 / 换网导致 IP 不符 / 非服务器签发）时刷新一次重试
function needRefreshToken(resp) {
    const a = resp && resp.body && resp.body.auth;
    if (!a) return false;
    if (a.tk_mismatch === true) return true;
    if (a.device_id === 'untrusted-token' || a.tk_error) return true;
    return false;
}

// 所有请求都必须带服务器签发的令牌。
// 拿不到令牌就不发请求 —— 没有令牌的请求服务端一律按未授权处理，
// 与其发出去被拒，不如把原因直接抛给上层。
const httpFetch = async (url, options = {}, retried = false) => {
    await ensureTokenFresh();
    if (!userToken) throw new Error('获取服务器令牌失败，请检查网络后重试');
    const headers = { ...(options.headers || {}) };
    headers['X-Token'] = userToken;
    if (clientHeader) headers['X-Client'] = clientHeader;
    const code = (LICENSE_CONFIG.code || '').trim();
    if (code) headers['X-License'] = code;
    if (!headers['User-Agent']) headers['User-Agent'] = 'lx-music';
    const out = await new Promise((resolve, reject) => {
        requestWithFallback(url, { ...options, headers }, (err, resp) => {
            if (err) return reject(err);
            resolve({ body: safeParseBody(resp.body), statusCode: resp.statusCode, headers: resp.headers || {} });
        });
    });
    if (!retried && needRefreshToken(out)) {
        userToken = '';
        tokenTimestamp = 0;
        tokenPromise = null;
        await ensureTokenFresh(true);
        return httpFetch(url, options, true);
    }
    return out;
};

function mapQuality(target, avail) {
    const pm = {
        '臻品母带': 'jymaster', '臻品音质2.0': 'sky', '臻品音质AI': 'jyeffect',
        '臻品音质': 'jyeffect', 'Hires 无损24-Bit': 'hires', 'Hi-Res': 'hires',
        'FLAC': 'flac', '320k': '320k', '192k': '192k', '128k': '128k',
        '空间音频': 'spatial', 'Spatial': 'spatial'
    };
    if (avail.includes(target)) return target;
    const m = pm[target]; if (m && avail.includes(m)) return m;
    const order = ['jymaster', 'sky', 'jyeffect', 'hires', 'flac24bit', 'spatial', 'master', 'flac', '320k', '192k', '128k'];
    for (const q of order) if (avail.includes(q)) return q;
    return avail[0] || '128k';
}

// -------------------- 酷我加密链接处理 --------------------
function processKwEncryptedUrl(data, source) {
    if (source !== 'kw' || !KW_DECRYPT_PROXY.allowEncryptedLossless) {
        return data?.url || '';
    }
    let ekey = null;
    if (data?.ekey) {
        ekey = typeof data.ekey === 'string' ? data.ekey.trim() : String(data.ekey).trim();
    }
    if (!ekey && data?.url && typeof data.url === 'string') {
        ekey = simpleGetQueryParam(data.url, 'ekey');
    }
    if (!ekey || !KW_DECRYPT_PROXY.url) {
        return data?.url || '';
    }
    const rawUrl = typeof data.url === 'string' ? data.url : String(data.url);
    try {
        return `${KW_DECRYPT_PROXY.url}?${KW_DECRYPT_PROXY.urlParamName}=${encodeURIComponent(rawUrl)}&${KW_DECRYPT_PROXY.ekeyParamName}=${encodeURIComponent(ekey)}`;
    } catch (e) {
        return rawUrl;
    }
}

// -------------------- 网络接口 --------------------
async function fetchIp() {
    try {
        const r = await httpFetch(buildUrl('primary', 'ip'), { timeout: 3000 });
        if (r.body?.ip) {
            userIp = r.body.ip;
        }
    } catch (e) {}
}

async function getWyChkszUrl(id, quality) {
    const level = CHKSZ_NETEASE_LEVEL_MAP[quality];
    if (!level) throw new Error('chksz不支持该品质');
    const url = `https://${URL_CONFIG.domains.chkszNew}${URL_CONFIG.paths.chkszNetease}?id=${id}&level=${level}&apikey=${encodeURIComponent(CHKSZ_CONFIG.apikey)}`;
    const resp = await httpFetch(url, { headers: { 'User-Agent': 'LX-Music-Mobile' }, timeout: 8000 });
    if (resp.statusCode !== 200 || resp.body.code !== 200 || !resp.body.data?.url) {
        throw new Error(`chksz网易失败(${resp.statusCode}): ${resp.body?.msg || '未返回url'}`);
    }
    return { url: resp.body.data.url, lyric: null, cover: resp.body.data.picUrl || null };
}

async function getTxChkszUrl(musicInfo, quality) {
    const size = CHKSZ_QQ_SIZE_MAP[quality];
    if (!size) throw new Error('chksz不支持该品质');
    const mid = musicInfo.songmid || musicInfo.id;
    if (!mid) throw new Error('缺少QQ mid');
    const url = `https://${URL_CONFIG.domains.chkszNew}${URL_CONFIG.paths.chkszQQ}?mid=${mid}&size=${size}&type=json&apikey=${encodeURIComponent(CHKSZ_CONFIG.apikey)}`;
    const resp = await httpFetch(url, { headers: { 'User-Agent': 'LX-Music-Mobile' }, timeout: 8000 });
    if (resp.statusCode !== 200 || resp.body.code !== 200 || !resp.body.url) {
        throw new Error(`chksz QQ失败(${resp.statusCode}): ${resp.body?.msg || '未返回url'}`);
    }
    return { url: resp.body.url, lyric: resp.body.lrc || null, cover: resp.body.cover || null };
}

async function getWyGDUrl(id, q) {
    const br = GD_BR_MAP[q] || '320';
    const url = buildUrl('gdStudio', 'gdApi', `&${URL_CONFIG.gdParams}&types=url&source=netease&id=${id}&br=${br}`);
    let resp = await httpFetch(url, { headers: { 'User-Agent': 'LX-Music-Mobile' }, timeout: 8000 });
    if (q === 'hires' && (resp.statusCode !== 200 || !resp.body.url)) {
        const fallbackUrl = buildUrl('gdStudio', 'gdApi', `&${URL_CONFIG.gdParams}&types=url&source=netease&id=${id}&br=740`);
        resp = await httpFetch(fallbackUrl, { headers: { 'User-Agent': 'LX-Music-Mobile' }, timeout: 8000 });
    }
    if (resp.statusCode !== 200 || !resp.body.url) {
        throw new Error(`GD接口状态${resp.statusCode}，未返回音频`);
    }
    return { url: resp.body.url, lyric: null, cover: null };
}

// 自建后端接口（通用）
async function getUrlFromBackend(source, musicInfo, quality) {
    const backendSource = SOURCE_MAP[source] || source;
    const baseUrl = buildUrl('primary', 'backend');
    const params = {};
    if (backendSource === 'kg') {
        const types = musicInfo._types || {};
        params.source = 'kg';
        params.quality = quality || '';
        params.songmid = musicInfo.songmid || musicInfo.id || '';
        params.albumId = musicInfo.albumId || '';
        params.mainHash = musicInfo.hash || '';
        if (types[quality]?.hash) params.hash = types[quality].hash;
    } else {
        params.source = backendSource;
        params.name = musicInfo.name || '';
        params.singer = musicInfo.singer || '';
        params.songmid = musicInfo.songmid || musicInfo.id || '';
        params.interval = musicInfo.interval || '';
        params.albumName = musicInfo.albumName || musicInfo.album || '';
        params.quality = quality || '';
    }
    const query = Object.keys(params).map(k => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`).join('&');
    const url = `${baseUrl}?${query}`;
    const resp = await httpFetch(url, { method: 'GET', timeout: 8000 });

    if (resp.statusCode !== 200) throw new Error(`后端接口状态${resp.statusCode}`);

    const data = resp.body;
    if (data.code !== 200) throw new Error(data.msg || '后端无可用链接');

    // 汽水音乐专用分支 —— 抖音加密流
    if (backendSource === 'qs') {
        const d = data.data || {};
        let streamUrl = d.url || '';

        if (streamUrl && d.key && !/[?&]key=/.test(streamUrl)) {
            streamUrl += (streamUrl.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(d.key);
        }

        if (!streamUrl) streamUrl = d.source_url || '';
        if (!streamUrl) throw new Error('汽水后端未返回流媒体链接');

        return {
            url: streamUrl,
            lyric: d.lyric || d.lrc || null,
            cover: d.cover || d.picture || d.album_pic || null,
        };
    }

    if (!data.url) throw new Error(data.msg || '后端无可用链接');
    const finalUrl = processKwEncryptedUrl(data, backendSource);
    return { url: finalUrl, lyric: data.lrc || null, cover: data.picture || null };
}

// -------------------- 核心：获取音乐URL --------------------
async function fetchMusicUrl(source, musicInfo, quality) {
    const id = musicInfo.hash ?? musicInfo.songmid ?? musicInfo.id;
    if (!id) throw new Error('缺少 songId');
    let actualQuality = mapQuality(quality, MUSIC_QUALITIES[source] || ['128k','320k','flac']);

    if (source === 'kw' && !KW_DECRYPT_PROXY.allowEncryptedLossless) {
        actualQuality = mapQuality(quality, ['128k','320k','flac']);
    }

    let result = { url: '', lyric: null, cover: null };
    let lastError = '';
    const chkszEnabled = !!(CHKSZ_CONFIG.apikey && CHKSZ_CONFIG.apikey.trim());

    // --- 酷我音乐 ---
    if (source === 'kw') {
        // 统一走本站取链：音质兜底、短链签名、加密解密都在服务端完成，
        // 插件里不再直连酷我，避免本地链路失效时整首放不出来。
        try {
            result = await getUrlFromBackend('kw', musicInfo, actualQuality);
        } catch (e) {
            lastError = `酷我取链失败: ${e.message}`;
        }
    }
    // --- 网易云音乐 ---
    else if (source === 'wy') {
        if (chkszEnabled && CHKSZ_CONFIG.enableNetease) {
            try {
                result = await getWyChkszUrl(id, actualQuality);
            } catch (e) {
                lastError = `chksz网易失败: ${e.message}`;
            }
        }

        if (!result.url) {
            try {
                result = await getUrlFromBackend('wy', musicInfo, actualQuality);
            } catch (e) {
                lastError = `后端聚合失败: ${e.message}`;
            }
        }

        if (!result.url && GD_SUPPORTED_QUALITIES.has(actualQuality)) {
            try {
                result = await getWyGDUrl(id, actualQuality);
            } catch (e) {
                lastError = `GD接口失败: ${e.message}`;
            }
        }
    }
    // --- QQ 音乐 ---
    else if (source === 'tx') {
        if (chkszEnabled && CHKSZ_CONFIG.enableQQ) {
            try {
                result = await getTxChkszUrl(musicInfo, actualQuality);
            } catch (e) { lastError = `chksz QQ失败: ${e.message}`; }
        }

        if (!result.url) {
            try {
                result = await getUrlFromBackend(source, musicInfo, actualQuality);
            } catch (e) { lastError = `后端失败: ${e.message}`; }
        }

        if (!result.url) {
            lastError = 'QQ 音乐音源部分时段不可用（上游接口收紧），会尽量维持；'
                + '建议优先使用网易云 / 酷狗 / 酷我 / 咪咕'
                + (lastError ? `｜${lastError}` : '');
        }
    }
    // --- 汽水音乐 ---
    else if (source === 'qs') {
        try {
            result = await getUrlFromBackend('qs', musicInfo, actualQuality);
        } catch (e) {
            lastError = `汽水后端失败: ${e.message}`;
        }
    }
    // --- 其他平台 ---
    else {
        try {
            result = await getUrlFromBackend(source, musicInfo, actualQuality);
        } catch (e) { lastError = `后端失败: ${e.message}`; }
    }

    extraCache.set(id, { lyric: result.lyric, cover: result.cover });

    const trimmedUrl = typeof result.url === 'string' ? result.url.trim() : '';
    if (typeof result.url !== 'string' || trimmedUrl.length < 1 || !trimmedUrl.match(/^https?:\/\//i)) {
        throw new Error(lastError || '获取播放链接失败');
    }

    return trimmedUrl;
}

// -------------------- 更新检查 --------------------
async function checkUpdate() {
    // 连不上更新服务时给用户一个明确提示，避免静默失败让人误以为已是最新。
    const manualUpdateUrl = 'https://' + URL_CONFIG.domains.primary + URL_CONFIG.paths.update;
    const alertManual = () => {
        try {
            send(EVENT_NAMES.updateAlert, {
                log: '无法连接到服务器，请手动查看更新',
                updateUrl: manualUpdateUrl
            });
        } catch (_) {}
    };
    try {
        const resp = await httpFetch(
            buildUrl('primary', 'version') + '?ver=' + encodeURIComponent(SCRIPT_VERSION),
            { timeout: 5000 }
        );
        if (resp.statusCode === 200 && resp.body && resp.body.update_url) {
            send(EVENT_NAMES.updateAlert, {
                log: resp.body.changelog || resp.body.message || `发现新版本 ${resp.body.version || ''}`,
                updateUrl: resp.body.update_url
            });
        } else if (resp.statusCode !== 200) {
            // 服务返回异常状态（5xx 等），同样视为更新服务不可用
            alertManual();
        }
    } catch (e) {
        // 网络层连不上（DNS / 超时 / 拿不到令牌）时提示手动查看更新
        alertManual();
    }
}

// -------------------- 启动连通性自检 --------------------
// 启动时并行探测配置里的所有域名，把状态/耗时直接打到日志，方便排查 DNS 与网络问题。
// 用裸 request（不带令牌），只测连通性；成功失败都不影响插件初始化。
async function probeDomains() {
    const entries = Object.keys(URL_CONFIG.domains).map((key) => [key, URL_CONFIG.domains[key]]);
    const tasks = entries.map(([key, host]) => new Promise((resolve) => {
        const url = `https://${host}/`;
        const t0 = Date.now();
        let done = false;
        let timer = null;
        const finish = (line) => {
            if (done) return;
            done = true;
            if (timer) { try { clearTimeout(timer); } catch (e) {} }
            try { console.log(line); } catch (e) {}
            resolve(line);
        };
        try { timer = setTimeout(() => finish(`[星海连通性] ${key}(${host}): 超时(>3.5s)`), 3500); } catch (e) {}
        request(url, { method: 'GET', timeout: 3000, headers: { 'User-Agent': 'lx-music' } }, (err, resp) => {
            const ms = Date.now() - t0;
            if (err) return finish(`[星海连通性] ${key}(${host}): 失败 - ${err.message || err} (${ms}ms)`);
            finish(`[星海连通性] ${key}(${host}): HTTP ${resp && resp.statusCode} (${ms}ms)`);
        });
    }));
    try { await Promise.all(tasks); } catch (e) {}
}

// -------------------- 事件处理 --------------------
on(EVENT_NAMES.request, async ({ action, source, info }) => {
    if (!source || !MUSIC_QUALITIES[source]) throw new Error(`不支持的音乐源: ${source}`);

    if (action === 'musicUrl') {
        if (!info?.musicInfo || !info.type) throw new Error('参数不完整');
        return fetchMusicUrl(source, info.musicInfo, info.type);
    }

    const id = info?.musicInfo?.hash ?? info?.musicInfo?.songmid ?? info?.musicInfo?.id;
    const cached = extraCache.get(id);
    if (action === 'lyric') return cached?.lyric ? { lyric: cached.lyric, tlyric: '' } : null;
    if (action === 'pic') return cached?.cover || null;
    throw new Error(`不支持的操作: ${action}`);
});

// -------------------- 启动 --------------------
(async () => {
    deviceId = generateDeviceId();
    clientHeader = buildClientHeader();
    ensureTokenFresh();
    availablePlatforms = ['wy', 'tx', 'kg', 'kw', 'mg', 'qs'];
    const sources = {};
    availablePlatforms.forEach(p => { sources[p] = { name: PLATFORM_NAMES[p], type: 'music', actions: ['musicUrl', 'lyric', 'pic'], qualitys: MUSIC_QUALITIES[p] }; });
    send(EVENT_NAMES.inited, { openDevMode: false, status: true, sources });
    probeDomains();
    fetchIp();
    checkUpdate();
})();
  }, {"wy": ["128k", "320k", "flac", "hires", "atmos", "master"], "tx": ["128k", "192k", "320k", "flac", "hires", "atmos", "atmos_plus", "master"], "kg": ["128k", "320k", "flac", "hires", "atmos", "master"], "kw": ["128k", "320k", "flac"], "mg": ["128k", "320k", "flac"], "qs": ["128k", "320k", "flac", "spatial", "hires"]});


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
  const BUILT_AT = 1798847059627;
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
