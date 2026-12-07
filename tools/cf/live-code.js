#!/usr/bin/env node
// 운영 워커 코드(Cloudflare API …/content/v2 응답)를 풀어 본문 · 모듈 이름 · sha1 을 낸다 — s502.
//   사용: node tools/cf/live-code.js <응답 본문 파일> <응답 머리글 파일> <본문을 쓸 파일>
//   출력(한 줄 JSON): {"name":"worker.js","sha1":"…","bytes":123,"parts":1}
//   모듈이 여러 개면 parts>1 — 이 도구를 쓰는 배포는 한 파일 워커만 다룬다.
'use strict';
const fs = require('fs'), crypto = require('crypto');
const [bodyF, hdrF, outF] = process.argv.slice(2);
const buf = fs.readFileSync(bodyF), t = buf.toString('latin1');
const ct = (fs.readFileSync(hdrF, 'latin1').match(/content-type:\s*([^\r\n]+)/i) || [])[1] || '';
const m = /boundary="?([^";]+)/i.exec(ct);
let name = '', body = t, parts = 1;
if (m) {
  const bd = '--' + m[1];
  const segs = t.split(bd).slice(1).filter(s => !/^--/.test(s));
  parts = segs.length;
  const s = segs[0] || '';
  const h = s.indexOf('\r\n\r\n');
  const head = s.slice(0, h);
  name = ((/filename="([^"]+)"/i.exec(head) || /name="([^"]+)"/i.exec(head) || [])[1]) || '';
  body = s.slice(h + 4).replace(/\r\n$/, '');
}
const b = Buffer.from(body, 'latin1');
fs.writeFileSync(outF, b);
console.log(JSON.stringify({ name, sha1: crypto.createHash('sha1').update(b).digest('hex'), bytes: b.length, parts }));
