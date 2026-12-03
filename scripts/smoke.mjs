// 端到端冒烟测试：用系统 Chrome（puppeteer-core）在移动端与桌面端两种视口下走一遍核心流程。
// 用法：npm run test:smoke   （dist/ 不存在时会先自动构建）
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const SHOTS = resolve(ROOT, '..', 'world-sim-shots');
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const TIMEOUT = 15000;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

function ensureBuild() {
  if (existsSync(join(DIST, 'index.html')) && !process.env.SMOKE_REBUILD) return;
  console.log('▶ 未找到 dist/，正在构建…');
  const r = spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) throw new Error('构建失败');
}

function serve() {
  return new Promise((ok) => {
    const server = createServer((req, res) => {
      const path = decodeURIComponent((req.url || '/').split('?')[0]);
      let file = normalize(join(DIST, path));
      if (!file.startsWith(DIST)) file = join(DIST, 'index.html');
      if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
      if (!existsSync(file)) {
        res.writeHead(404).end('not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(readFileSync(file));
    });
    server.listen(0, '127.0.0.1', () => ok({ server, port: server.address().port }));
  });
}

function assert(cond, msg) {
  if (!cond) throw new Error('断言失败：' + msg);
}

const VIEWPORTS = [
  { name: 'mobile', viewport: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
  { name: 'desktop', viewport: { width: 1440, height: 900, deviceScaleFactor: 1 } },
];

async function runViewport(browser, base, vp) {
  const tag = `[${vp.name}]`;
  const log = (m) => console.log(`${tag} ${m}`);
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT);
  await page.setViewport(vp.viewport);
  if (vp.viewport.isMobile) await page.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1');
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));

  const t = (id) => `[data-testid="${id}"]`;
  const click = async (sel) => {
    const el = await page.waitForSelector(sel, { visible: true });
    await el.click();
  };
  const text = (sel) => page.$eval(sel, (el) => el.textContent.trim());
  const shot = async (name) => {
    // 清掉提示条再截图，避免「已保存 / 已撤销」叠在故事或地图上
    await page.evaluate(() => document.querySelectorAll('.toast').forEach((el) => el.remove()));
    await page.waitForFunction(() => !document.querySelector('.toast'), { timeout: 2000 });
    await new Promise((r) => setTimeout(r, 200));
    await page.screenshot({ path: join(SHOTS, name) });
    log(`截图 ${name}`);
  };
  const waitTurn = (n) => page.waitForFunction((sel, want) => document.querySelector(sel)?.textContent.trim() === want && !document.querySelector('[data-testid="pending-turn"]'), {}, t('turn-counter'), `第 ${n} 回合`);
  const typeAction = async (s) => {
    await click(t('action-input'));
    await page.type(t('action-input'), s);
    await click(t('send-btn'));
  };
  const menu = async (key) => {
    await click(t('game-menu'));
    await click(t(`menu-${key}`));
  };

  // 1. 大厅
  await page.goto(`${base}/index.html?demoDelay=0#/`, { waitUntil: 'networkidle0' });
  await page.waitForSelector(t('world-card'));
  const cards = await page.$$eval(`${t('section-hot')} ${t('world-card')}`, (els) => els.map((e) => e.dataset.world));
  assert(cards.length >= 6, `热门区应至少有 6 张世界卡片，实际 ${cards.length}`);
  for (const id of ['life', 'ww2', 'school', 'business']) assert(cards.includes(id), `缺少世界卡片 ${id}`);
  assert((await text('.logo')).includes('万界'), '应显示品牌名');
  assert((await page.$$(t('collection'))).length >= 2, '应至少有 2 个合集');
  await shot(`gallery-${vp.name}.png`);
  log(`大厅渲染 ${cards.length} 张卡片`);

  // 2. 设置：默认演示模式；切到 Gemini 时显示密钥与模型字段
  await click(t('open-settings'));
  await page.waitForSelector(t('settings'), { visible: true });
  assert((await page.$eval(t('provider-select'), (el) => el.value)) === 'demo', '默认提供商应为演示模式');
  await page.select(t('provider-select'), 'gemini');
  await page.waitForSelector(t('gemini-fields'), { visible: true });
  assert((await page.$eval(t('gemini-key'), (el) => el.value)) === '', '密钥应为空');
  assert((await page.$eval(t('gemini-model'), (el) => el.value)) === 'gemini-3.8-flash', '默认模型应为 gemini-3.8-flash');
  if (vp.name === 'mobile') await shot('settings-mobile.png');
  await page.select(t('provider-select'), 'demo');
  await page.waitForSelector(t('demo-note'), { visible: true });
  await click(t('settings-done'));
  await page.waitForSelector(t('settings'), { hidden: true });
  log('设置对话框通过');

  // 3. 自定义世界（仅移动端走完整流程）
  if (vp.name === 'mobile') {
    await click(t('create-world'));
    await page.waitForSelector(t('custom-form'));
    await page.type(t('cw-title'), '蒸汽群岛');
    await page.type(t('cw-blurb'), '云海之上的飞艇冒险');
    await page.type(t('cw-setting'), '漂浮在云海上的群岛，蒸汽飞艇是唯一的交通工具。');
    await page.type(t('cw-role'), '一艘走私飞艇的年轻船长');
    await click(t('cw-tag-奇幻'));
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot('custom-world-mobile.png');
    await click(t('cw-save'));
    await page.waitForSelector(`${t('section-mine')} ${t('world-card')}`);
    assert((await text(`${t('section-mine')} .world-title`)) === '蒸汽群岛', '自定义世界应出现在「我的世界」');
    log('自定义世界创建通过');
  }

  // 4. 人生模拟：3 个回合（选项 / 自由输入 / 选项）→ 撤销 → 存到槽位 1
  await click(`${t('section-hot')} [data-world="life"] .world-card-main`);
  await page.waitForSelector(t('world-detail'));
  await click(t('start-game'));
  await page.waitForSelector(t('game'));
  assert((await text(t('turn-counter'))) === '第 1 回合', '开局应为第 1 回合');
  await click(t('choice'));
  await waitTurn(2);
  await typeAction('认真读书，然后和街坊的孩子们一起玩');
  await waitTurn(3);
  assert((await page.$eval(t('action-input'), (el) => el.value)) === '', '发送后输入框应清空');
  const actions = await page.$$eval(t('player-action'), (els) => els.map((e) => e.textContent));
  assert(actions.some((a) => a.includes('认真读书')), '自由输入的行动应显示在故事里');
  await click(t('choice'));
  await waitTurn(4);
  assert((await page.$$(t('gm-card'))).length === 4, '应有 4 张主持人卡片（序章 + 3 回合）');
  if (vp.name === 'mobile') {
    await click(t('open-status'));
    await page.waitForSelector(`${t('status-sheet')} ${t('stat-健康')}`, { visible: true });
    await click(t('status-sheet-close'));
    await page.waitForSelector(t('status-sheet'), { hidden: true });
  } else {
    await page.waitForSelector(`${t('side-panel')} ${t('stat-健康')}`, { visible: true });
  }
  await shot(`game-${vp.name}.png`);
  await menu('undo');
  await waitTurn(3);
  assert((await page.$$(t('gm-card'))).length === 3, '撤销后应剩 3 张主持人卡片');
  await menu('slots');
  await click(t('slot-save-1'));
  await page.waitForSelector(t('slot-1-info'));
  const slot = await page.evaluate(() => JSON.parse(localStorage.getItem('wjsim.slots.life') || '[]')[0]);
  assert(slot && slot.session.turns.length === 3, '槽位 1 应保存了 3 个回合的存档');
  await click(t('slots-close'));
  await page.waitForSelector(t('slots'), { hidden: true });
  log('人生模拟：3 回合 + 撤销 + 存档槽通过');

  // 5. 二战：选德国，进攻波兰，地图变色
  await page.goto(`${base}/index.html?demoDelay=0#/world/ww2`);
  await page.waitForSelector(t('world-detail'));
  await click(t('setup-nation-GER'));
  await click(t('start-game'));
  await page.waitForSelector(`${t('game')}[data-world="ww2"]`);
  await page.waitForSelector('[data-region="PLW"]', { visible: true });
  const fill = (id) => page.$eval(`[data-region="${id}"]`, (el) => el.getAttribute('fill'));
  const before = await fill('PLW');
  const german = await fill('GEE');
  assert(before !== german, '开局时波兰西部与德国颜色应不同');
  await typeAction('进攻 波兰');
  await waitTurn(2);
  const after = await fill('PLW');
  assert(after !== before, `进攻后波兰西部的填充色应改变（${before} → ${after}）`);
  assert(after === german, '波兰西部应变为德国的颜色');
  const chips = await page.$$eval(`${t('changes')} span`, (els) => els.map((e) => e.textContent));
  assert(chips.includes('德国 占领 波兰西部'), '回合变化标签应包含领土变化');
  await click(t('choice'));
  await waitTurn(3);
  await page.$eval('[data-region="FRN"]', (el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForSelector(t('map-attack'), { visible: true });
  assert((await text(t('map-info'))).includes('法国北部'), '点按地区应显示名称与归属');
  await shot(`map-${vp.name}.png`);
  await click(t('map-attack'));
  assert((await page.$eval(t('action-input'), (el) => el.value)) === '进攻 法国北部', '应把进攻指令填入输入框');
  log('二战：进攻波兰后地图变色通过');

  // 5b.（仅桌面端）人生模拟走到终点 → 以继承人身份继续；导入存档（合法 / 非法）
  if (vp.name === 'desktop') {
    await page.goto(`${base}/index.html?demoDelay=0#/world/life`);
    await page.waitForSelector(t('world-detail'));
    await page.type(t('setup-seed'), 'smoke-heir');
    await click(t('start-game'));
    await page.waitForSelector(`${t('game')}[data-world="life"]`);
    for (let i = 0; i < 14 && !(await page.$(t('game-over'))); i++) {
      await typeAction('快进十年');
      await page.waitForFunction((n) => document.querySelectorAll('[data-testid="gm-card"]').length >= n && !document.querySelector('[data-testid="pending-turn"]'), {}, i + 2);
    }
    await page.waitForSelector(t('game-over'));
    assert((await text(t('story-log'))).includes('【墓志铭】'), '结局应包含墓志铭');
    assert(await page.$eval(t('action-input'), (el) => el.disabled), '完结后输入框应禁用');
    const deadUrl = page.url();
    await click(t('continue-heir'));
    await page.waitForFunction((u) => location.href !== u && document.querySelector('[data-testid="turn-counter"]')?.textContent.trim() === '第 1 回合', {}, deadUrl);
    assert((await text(t('side-panel'))).includes('第 2 代'), '继承人应为第 2 代');
    log('人生模拟：寿终 → 继承人通过');

    const exported = await page.evaluate(() => {
      const id = location.hash.split('/').pop();
      return JSON.stringify({ app: 'wjsim', version: 1, exportedAt: Date.now(), session: JSON.parse(localStorage.getItem('wjsim.session.' + id)) });
    });
    const good = join(tmpdir(), `wjsim-smoke-good-${process.pid}.json`);
    const bad = join(tmpdir(), `wjsim-smoke-bad-${process.pid}.json`);
    writeFileSync(good, exported);
    writeFileSync(bad, '{"app":"something-else"}');
    const input = await page.$(t('import-file'));
    await input.uploadFile(bad);
    await page.waitForSelector(t('toast-error'));
    assert((await text(t('toast-error'))).includes('导入失败'), '非法存档应提示导入失败');
    const beforeImport = page.url();
    await (await page.$(t('import-file'))).uploadFile(good);
    await page.waitForFunction((u) => location.href !== u, {}, beforeImport);
    await page.waitForSelector(t('game'));
    assert((await text(t('turn-counter'))) === '第 1 回合', '导入的存档应可继续游玩');
    rmSync(good, { force: true });
    rmSync(bad, { force: true });
    log('存档导入（合法 / 非法）通过');
  }

  // 6. 回到大厅：继续游戏与本地回合统计
  await page.goto(`${base}/index.html?demoDelay=0#/`);
  await page.waitForSelector(t('continue-card'));
  assert((await page.$$(t('continue-card'))).length >= 2, '「继续游戏」应列出两份存档');
  assert((await text(`${t('section-hot')} [data-world="ww2"] .meta-local`)).includes('你玩了 2 回合'), '卡片应显示本地回合数');

  assert(errors.length === 0, `不应有控制台错误：\n  ${errors.join('\n  ')}`);
  await context.close();
  log('✔ 全部通过');
}

async function main() {
  ensureBuild();
  mkdirSync(SHOTS, { recursive: true });
  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}`;
  console.log(`▶ 静态服务：${base}（dist/）  Chrome：${CHROME}`);
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--hide-scrollbars'] });
  let failed = false;
  try {
    for (const vp of VIEWPORTS) await runViewport(browser, base, vp);
  } catch (e) {
    failed = true;
    console.error('✘ 冒烟测试失败：', e.message);
    try {
      const pages = await browser.pages();
      const last = pages[pages.length - 1];
      if (last) await last.screenshot({ path: join(SHOTS, 'failure.png') });
    } catch {
      /* 忽略 */
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (failed) process.exit(1);
  console.log(`✔ 冒烟测试通过，截图已保存到 ${SHOTS}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
