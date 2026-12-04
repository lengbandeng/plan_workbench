'use strict';
/* 浏览器单例容器：run.js 负责 launch/close，各 spec 通过它拿浏览器 */
let browser = null;

module.exports = {
  set(b) { browser = b; },
  get() {
    if (!browser) throw new Error('浏览器尚未初始化（应由 run.js 调用 set）');
    return browser;
  }
};