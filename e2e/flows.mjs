// Bedientests gegen den Produktions-Build. Aufruf: npm run build && npm run preview, dann node e2e/flows.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL_, addPlayers, chromium, key, open, visit } from './lib.mjs';

const browser = await chromium.launch();
const big = (p) => p.locator('.p-active .big').textContent();
const active = (p) => p.locator('.p-active .name').textContent();
/** Wartet kurz auf den erwarteten Wert; bleibt er aus, ist eine Eingabe verloren gegangen. */
const is = async (read, want) => {
  let got;
  for (let i = 0; i < 30 && (got = await read()) !== want; i++) await new Promise((r) => setTimeout(r, 50));
  assert.equal(got, want);
};
const begin = async (p, setup, names) => {
  await p.goto(`${URL_}#/setup/${setup}`);
  if (names) await addPlayers(p, names);
  await p.getByRole('button', { name: 'Spiel starten' }).click();
};
const tests = {
  async 'X01: Eingabe, Speicherung, Fortsetzen, Korrektur, Sieg, Statistik'() {
    const p = await open(browser);
    await begin(p, 'x01/301', ['Anna', 'Ben']);
    await visit(p, 100);
    await is(() => active(p), 'Ben');
    await visit(p, 60);
    await is(() => big(p), '201');
    // unmögliche Aufnahme wird abgewiesen
    for (const d of '179') await key(p, d);
    assert.ok(await p.locator('.key.ok').isDisabled());
    assert.match(await p.getByRole('alert').textContent(), /179 geht nicht/);
    await key(p, 'Ziffer löschen'); await key(p, 'Ziffer löschen'); await key(p, 'Ziffer löschen');
    // Neuladen mitten im Spiel
    await p.reload();
    await is(() => big(p), '201');
    await p.goto(URL_);
    await p.getByText('X01 fortsetzen').click();
    await is(() => big(p), '201');
    // Schnelltaste: ein Tipp genügt
    await key(p, '100');
    await is(() => active(p), 'Ben');
    await p.getByRole('button', { name: 'Zurück', exact: true }).click();
    await is(() => active(p), 'Anna');
    // Korrektur der ersten Aufnahme 100 → 140
    await p.getByRole('button', { name: 'Aufnahmen und Regeln' }).click();
    await p.locator('.log-row').last().click();
    await visit(p, 140);
    await p.getByText('Aufnahme korrigiert').waitFor();
    await is(() => big(p), '161');
    await visit(p, 121);
    await visit(p, 60);
    await is(() => big(p), '40');
    await key(p, 'Bust');
    await p.locator('.ask-keys').getByRole('button', { name: '2' }).click();
    await visit(p, 60);
    await is(() => big(p), '40');
    await key(p, 'Check');
    await p.locator('.ask-keys').getByRole('button', { name: '2' }).click(); // Dart 2
    await p.locator('.ask-keys').getByRole('button', { name: '2' }).click(); // 2 auf Doppel
    await p.getByText('Gewonnen', { exact: true }).waitFor();
    assert.equal(await p.locator('.winner strong').textContent(), 'Anna');
    // Rückgängig nach Spielende
    await p.getByRole('button', { name: 'Letzte zurücknehmen' }).click();
    await is(() => big(p), '40');
    await key(p, 'Check');
    await p.locator('.ask-keys').getByRole('button', { name: '1' }).click();
    await p.getByText('Gewonnen', { exact: true }).waitFor();
    await p.getByRole('button', { name: 'Fertig' }).click();
    await p.goto(`${URL_}#/players`);
    await p.getByText('Anna').click();
    // 301 Punkte in 3+3+3+1 Darts, 2 Fehlversuche + 1 Treffer
    const stats = await p.locator('.key-stats').textContent();
    assert.match(stats, /90,30/); assert.match(stats, /33 %/);
    // Umbenennen wirkt im Verlauf
    await p.getByRole('button', { name: 'Umbenennen' }).click();
    await p.getByRole('textbox', { name: 'Name' }).fill('Ännchen');
    await p.getByRole('button', { name: 'Speichern' }).click();
    await p.goto(`${URL_}#/history`);
    await p.getByText('Ännchen').waitFor();
    return p;
  },
  async 'X01 mit Einzeldarts: Autowechsel, Bust, Checkout'() {
    const p = await open(browser);
    await begin(p, 'x01/301', ['Cem']);
    await p.getByRole('radio', { name: 'Darts' }).click();
    const t = async (...codes) => {
      for (const c of codes) {
        if (c[0] === 'T') await p.getByRole('radio', { name: 'Triple' }).click();
        if (c[0] === 'D' && c !== 'Daneben') await p.getByRole('radio', { name: 'Double' }).click();
        await key(p, c);
      }
    };
    await t('T20', 'T20', 'T20', 'T20', '20', '1');
    await is(() => big(p), '40');
    await t('D19');
    await is(() => big(p), '2');
    await t('1'); // Rest 1 → Bust
    await is(() => big(p), '40');
    await p.reload();
    await is(() => big(p), '40');
    await t('20', 'D10');
    await p.getByText('Beendet').waitFor();
    return p;
  },
  async 'Tastatur am Desktop'() {
    const p = await open(browser, { viewport: { width: 1280, height: 800 } });
    await begin(p, 'x01/501', ['Dana', 'Eli']);
    await p.waitForSelector('.p-active');
    const state = (want) => is(async () => `${await active(p)} ${await big(p)}`, want);
    await p.keyboard.type('140'); await p.keyboard.press('Enter');
    await state('Eli 501');
    await p.keyboard.type('45'); await p.keyboard.press('Enter');
    await state('Dana 361');
    await p.keyboard.press('Control+z');
    await state('Eli 501');
    return p;
  },
  async 'Korrektur nach Spielende öffnet das Spiel wieder, Kürzung wird bestätigt'() {
    const p = await open(browser);
    await begin(p, 'x01/301', ['Ida', 'Jo']);
    for (const v of [100, 60, 100, 60]) await visit(p, v);
    await visit(p, 41); // Rest 60
    await visit(p, 60);
    await key(p, 'Check');
    await p.locator('.ask-keys').getByRole('button', { name: '2' }).click();
    await p.getByText('Gewonnen', { exact: true }).waitFor();
    await p.locator('.log-row').last().click();
    await visit(p, 20, 0);
    await is(() => active(p), 'Jo');
    // 100 → 160 lässt Rest 41: Die folgende 41 wäre damit der Checkout, zwei Aufnahmen entfallen
    await p.getByRole('button', { name: 'Aufnahmen und Regeln' }).click();
    await p.locator('.log-row').nth(4).click();
    await visit(p, 160);
    await p.getByText('2 spätere Aufnahmen entfallen').waitFor();
    await p.getByRole('button', { name: 'Korrigieren' }).click();
    await p.getByText('Gewonnen', { exact: true }).waitFor();
    return p;
  },
  async 'Gäste, Bob’s 27 und Revanche'() {
    const p = await open(browser);
    await p.goto(`${URL_}#/setup/bobs27`);
    await p.getByRole('button', { name: 'Hinzufügen' }).click();
    await p.getByRole('button', { name: 'Als Gast' }).click();
    await p.getByRole('button', { name: 'Spiel starten' }).click();
    for (let i = 0; i < 5; i++) await p.locator('.key').filter({ hasText: '0' }).first().click(); // 27−2−4−6−8−10
    await p.getByText('Beendet').waitFor();
    assert.match(await p.locator('tr.lead').textContent(), /-3/);
    await p.getByRole('button', { name: 'Revanche' }).click();
    await is(() => big(p), '27');
    return p;
  },
  async 'Sicherung: exportieren, löschen, einspielen'() {
    const p = await open(browser);
    await begin(p, 'cricket', ['Finn', 'Gina']);
    await p.waitForSelector('.cricket');
    await p.goto(`${URL_}#/settings`);
    const [dl] = await Promise.all([p.waitForEvent('download'), p.getByText('Sicherung erstellen').click()]);
    const file = await dl.path();
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).players.length, 2);
    await p.getByRole('button', { name: 'Alles löschen' }).click();
    await p.locator('dialog').getByRole('button', { name: 'Alles löschen' }).click();
    await p.getByText('0 Spieler und 0 Spiele').waitFor();
    await p.setInputFiles('input[type=file]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{kaputt') });
    await p.getByText('keine gültige Sicherung').waitFor();
    await p.setInputFiles('input[type=file]', { name: 'b.json', mimeType: 'application/json', buffer: readFileSync(file) });
    await p.getByText('2 Spieler und 1 Spiel, nur').waitFor();
    return p;
  },
  async 'Sofortiges Neuladen nach jeder Eingabe verliert nichts'() {
    const p = await open(browser);
    await begin(p, 'x01/901', ['Kim']);
    for (let i = 1; i <= 8; i++) {
      // Eingabe und Neuladen im selben Augenblick, vor jedem asynchronen Schreiben
      await Promise.all([
        p.waitForEvent('load'),
        p.locator('.key.quick').filter({ hasText: /^26$/ }).evaluate((el) => { el.click(); location.reload(); }),
      ]);
      await is(() => big(p), String(901 - 26 * i));
    }
    return p;
  },
  async 'Leistungsentwicklung: neues Spiel, Kennzahl, Auswahl, Vollbild'() {
    const p = await open(browser);
    const finish = async (...totals) => {
      await begin(p, 'x01/301');
      for (const t of totals) await visit(p, t);
      await p.locator('.ask-keys').getByRole('button', { name: '3' }).click();
      const attempts = p.locator('.ask-keys').getByRole('button', { name: '1' });
      await p.getByRole('button', { name: 'Revanche' }).or(attempts).first().waitFor();
      if (await attempts.count()) await attempts.click();
      await p.getByRole('button', { name: 'Revanche' }).waitFor();
    };
    await p.goto(`${URL_}#/setup/x01/301`);
    await addPlayers(p, ['Anna']);
    await finish(100, 100, 101); // 9 Darts, Average 100,3
    const profile = async () => {
      await p.goto(`${URL_}#/players`);
      await p.getByText('Anna').first().click();
      await p.locator('.chart .dot.on').waitFor();
    };
    const value = () => p.locator('.dev .readout-value').first().innerText();
    await profile();
    await is(value, '100,3');
    assert.equal(await p.locator('.dev').getByText('Erstes Spiel').count(), 1);
    await finish(60, 60, 60, 60, 61); // 15 Darts, Average 60,2
    await profile();
    await is(value, '60,2');
    assert.match(await p.locator('.dev .readout-delta').innerText(), /−40,1\s*schlechter/);
    await p.locator('.chart').focus();
    await p.keyboard.press('ArrowLeft');
    await is(value, '100,3');
    // Mehr Darts sind schlechter, obwohl der Wert steigt
    await p.getByLabel('Kennzahl').selectOption('legDarts');
    await p.locator('.chart').focus();
    await p.keyboard.press('End');
    await is(value, '15,0');
    assert.match(await p.locator('.dev .readout-delta').innerText(), /\+6\s*schlechter/);
    await p.getByRole('button', { name: 'Leistungsentwicklung im Vollbild' }).click();
    await is(() => p.locator('dialog.full tbody tr').count(), 2);
    await p.keyboard.press('Escape');
    await is(() => p.locator('dialog').count(), 0);
    return p;
  },
  async 'Offline: Start und Spiel ohne Netz'() {
    const p = await open(browser);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.waitForFunction(() => caches.keys().then((k) => k.length === 1));
    await p.reload();
    await p.context().setOffline(true);
    await p.reload();
    await begin(p, 'x01/501', ['Hugo']);
    await visit(p, 60);
    await is(() => big(p), '441');
    await p.reload();
    await is(() => big(p), '441');
    return p;
  },
  async 'Installierbar: Manifest ohne Beanstandung'() {
    const p = await open(browser);
    await p.evaluate(() => navigator.serviceWorker.ready);
    const cdp = await p.context().newCDPSession(p);
    const m = await cdp.send('Page.getAppManifest');
    assert.deepEqual(m.errors, []);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    assert.deepEqual(installabilityErrors.filter((e) => e.errorId !== 'in-incognito'), []);
    return p;
  },
};

const results = await Promise.all(Object.entries(tests).map(async ([name, fn]) => {
  try {
    const p = await fn();
    assert.deepEqual(p.errors, []);
    return [true, name];
  } catch (e) {
    return [false, `${name}\n    ${String(e.message ?? e).slice(0, 700)}`];
  }
}));
results.forEach(([ok, t]) => console.log(ok ? '✓' : '✗', t));
await browser.close();
process.exit(results.every(([ok]) => ok) ? 0 : 1);
