#!/usr/bin/env node
/**
 * 在只读 lx 沙箱中试运行候选脚本，提取 inited 事件声明的平台与音质能力。
 * 用法：node inspect_qualitys.js < items.json
 * 输出：JSON 数组 [{ id, qualitys: {kw:[...]}, lossless, flac24, platforms, error }]
 */
const vm = require('vm');

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  let items;
  try {
    items = JSON.parse(raw);
  } catch (e) {
    console.error('invalid input:', e.message);
    process.exit(1);
  }
  const out = items.map((item) => {
    const EVENT_NAMES = { inited: 'inited', request: 'request', updateAlert: 'updateAlert' };
    let inited = null;
    const lx = {
      version: '2.0.0',
      env: 'desktop',
      EVENT_NAMES,
      currentScriptInfo: { name: item.id || '', version: '', rawScript: item.code || '' },
      on() {},
      send(event, data) {
        if (event === EVENT_NAMES.inited) inited = data;
      },
      request(url, options, callback) {
        setTimeout(() => callback(new Error('offline')), 0);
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
    Object.defineProperty(sandbox, 'lx', {
      value: lx, writable: false, configurable: false, enumerable: true,
    });
    Object.defineProperty(sandbox, 'globalThis', {
      value: sandbox, writable: false, configurable: false,
    });
    let error = null;
    try {
      vm.runInNewContext(item.code || '', sandbox, {
        filename: (item.id || 'source') + '.js',
        timeout: 4000,
      });
    } catch (e) {
      error = e && e.message ? e.message : String(e);
    }
    const qualitys = {};
    const sources = inited && inited.sources ? inited.sources : {};
    for (const key of Object.keys(sources)) {
      const q = sources[key] && sources[key].qualitys;
      if (Array.isArray(q)) qualitys[key] = q.map(String);
    }
    const all = [].concat(...Object.values(qualitys));
    const lossless = all.some((q) => /flac|hires|lossless|sq|24bit/i.test(q));
    const flac24 = all.some((q) => /flac24|hires|24bit/i.test(q));
    return {
      id: item.id,
      qualitys,
      platforms: Object.keys(sources),
      lossless,
      flac24,
      error,
    };
  });
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
});
