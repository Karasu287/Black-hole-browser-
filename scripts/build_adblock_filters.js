const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { FILTER_SOURCES, httpsGetText, compileFilterLists } = require('../src/main/adblockParser');

(async () => {
  console.log('Downloading AdGuard & Peter Lowe filter lists...');
  const payloads = [];
  for (const src of FILTER_SOURCES) {
    console.log('  -> fetching', src.name);
    const text = await httpsGetText(src.url, 20000);
    payloads.push({ name: src.name, text });
  }

  const compiled = compileFilterLists(payloads);
  const jsonBuf = Buffer.from(JSON.stringify(compiled), 'utf8');
  const gzBuf = zlib.gzipSync(jsonBuf, { level: 9 });

  const outPath = path.join(__dirname, '../src/main/data/adblock_filters.json.gz');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, gzBuf);

  console.log('Built adblock_filters.json.gz:', {
    domains: compiled.domains.length,
    thirdPartyDomains: compiled.thirdPartyDomains.length,
    allowDomains: compiled.allowDomains.length,
    globalCosmetic: compiled.globalCosmetic.length,
    domainCosmeticHosts: Object.keys(compiled.domainCosmetic).length,
    rawKB: (jsonBuf.length / 1024).toFixed(1),
    gzipKB: (gzBuf.length / 1024).toFixed(1)
  });
})();
