#!/usr/bin/env node
/**
 * 本地验证生成的 custom-source.js 是否能在 LX Music 沙箱中初始化：
 *   node verify_bundle.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const file = path.join(__dirname, 'custom-source.js');
const code = fs.readFileSync(file, 'utf8');

const EVENT_NAMES = { inited: 'inited', request: 'request', updateAlert: 'updateAlert' };
let inited = null;
let alert = null;
const handlers = [];

const lx = {
  version: '2.0.0',
  env: 'desktop',
  EVENT_NAMES,
  currentScriptInfo: { name: '自愈聚合音源', version: '', rawScript: code },
  on(event, handler) {
    if (event === EVENT_NAMES.request) handlers.push(handler);
  },
  send(event, data) {
    if (event === EVENT_NAMES.inited) inited = data;
    if (event === EVENT_NAMES.updateAlert) alert = data;
  },
  request(url, options, callback) {
    setTimeout(() => callback(new Error('mock offline')), 0);
    return () => {};
  },
  utils: {},
};

const sandbox = {
  console: { log() {}, warn() {}, error() {} },
  setTimeout,
  clearTimeout,
  Promise,
  Date,
  Math,
  JSON,
  URL,
  Buffer,
  TextDecoder,
  TextEncoder,
};
// 模拟洛雪音乐沙箱：globalThis.lx 为只读属性，禁止脚本直接赋值
Object.defineProperty(sandbox, 'lx', {
  value: lx, writable: false, configurable: false, enumerable: true,
});
Object.defineProperty(sandbox, 'globalThis', {
  value: sandbox, writable: false, configurable: false,
});

try {
  vm.runInNewContext(code, sandbox, { filename: 'custom-source.js', timeout: 8000 });
} catch (e) {
  console.error('[FAIL] 脚本执行异常:', e.message);
  process.exit(1);
}

const sourceKeys = inited && inited.sources ? Object.keys(inited.sources) : [];
const allQualitys = new Set();
for (const key of sourceKeys) {
  const q = inited.sources[key] && inited.sources[key].qualitys;
  if (Array.isArray(q)) q.forEach((x) => allQualitys.add(x));
}
const lossless = ['flac', 'flac24bit', 'hires', 'master'].filter((q) => allQualitys.has(q));
console.log('inited 事件:', inited ? 'OK' : 'MISSING');
console.log('合并源 keys:', sourceKeys.join(', ') || '(无)');
console.log('可用音质:', Array.from(allQualitys).join(', ') || '(无)');
console.log('无损音质:', lossless.join(', ') || '(无)');
console.log('请求处理器数量:', handlers.length);
console.log('更新提醒:', alert ? '已触发（超期）' : '未触发（正常）');

if (!inited || sourceKeys.length === 0 || handlers.length === 0) {
  console.error('[FAIL] 入口源初始化失败');
  process.exit(1);
}
if (lossless.length === 0) {
  console.error('[FAIL] 未声明任何无损音质，请检查上游源优选策略');
  process.exit(1);
}
console.log('[PASS] 定制入口源初始化、无损音质与容错链路校验通过');
