// Sitedeki motoru (hy-motor.js) aynı sorularla test eder: node test_tarayici.js
const fs = require('fs'), path = require('path');
const oku = f => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
const motor = require('../site/hy-motor.js').olustur(oku('../site/bilgi_tabani.json'));
let toplam = 0, hatali = 0;
for (const [beklenen, liste] of Object.entries(oku('test_sorular.json'))) for (const s of liste) {
  const r = motor.cevapla(s, ''), gelen = r.id || 'ANLASILMADI';
  toplam++;
  if (beklenen === 'NEFES_YOK_DEGIL' ? gelen === 'nefes_yok' : gelen !== beklenen) {
    hatali++; console.log(`YANLIŞ  ${s}  beklenen=${beklenen}  gelen=${gelen}  skor=${r.skor}`);
  }
}
console.log(`${toplam - hatali}/${toplam} doğru`);
process.exit(hatali ? 1 : 0);
