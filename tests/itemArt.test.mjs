import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { itemArt } from '../src/ui/itemArt.ts';
import { items } from '../src/story/items.ts';

const MODES = ['zoom', 'open', 'flip'];
const ITEM_IMAGE = /^\/(?:items|ui)\/[a-z0-9-]+\.webp$/;

function assertOfflineWebp(src, label) {
  assert.match(src, ITEM_IMAGE, `${label} 应指向本地物品素材：${src}`);
  const file = join(process.cwd(), 'public', src.replace(/^\//, ''));
  assert.ok(existsSync(file), `${label} 不存在：${src}`);
  const head = readFileSync(file).subarray(0, 12);
  assert.equal(head.subarray(0, 4).toString('ascii'), 'RIFF', `${label} 不是 WebP：${src}`);
  assert.equal(head.subarray(8, 12).toString('ascii'), 'WEBP', `${label} 不是 WebP：${src}`);
}

test('十件随身物品都有可用的实物图映射，翻面/翻开类还带背面图与背面文字', () => {
  const ids = Object.keys(items);
  assert.equal(ids.length, 10, '物品清单应覆盖十件物品');
  assert.deepEqual(Object.keys(itemArt).sort(), ids.sort(), '物品图映射与物品清单必须一一对应');

  for (const id of ids) {
    const art = itemArt[id];
    const label = `物品 ${id}`;
    assert.ok(MODES.includes(art.mode), `${label} 的呈现方式不合法：${art.mode}`);
    assert.ok(art.alt.trim().length > 8, `${label} 缺少可读的替代文本`);
    assertOfflineWebp(art.front, `${label} 正面图`);
    assertOfflineWebp(art.deskFront, `${label} 木案透明图`);

    // 翻开账本和翻面照片必须同时具备背面图与背面文字，否则检视页会翻出空白。
    if (art.mode === 'flip' || art.mode === 'open') {
      assert.ok(art.back, `${label} 的 ${art.mode} 呈现需要背面图`);
      assertOfflineWebp(art.back, `${label} 背面图`);
      assert.ok(Array.isArray(art.backText) && art.backText.length > 0,
        `${label} 的 ${art.mode} 呈现需要背面文字`);
      assert.ok(art.backText.every(text => typeof text === 'string' && text.trim().length > 0),
        `${label} 的背面文字不能为空行`);
      if (art.backAlt !== undefined) {
        assert.ok(art.backAlt.trim().length > 0, `${label} 的背面替代文本不能为空`);
      }
    }
  }
});
