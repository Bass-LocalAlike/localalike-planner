// Storefront pages (/site/shop…) for Local Aroi and Local Alot: public view only, both languages, honest buying options.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { seedSite } from '../lib/website/model.ts';
import { renderSite } from '../lib/website/render.ts';
import { publicProduct, cleanProduct } from '../lib/commerce/model.ts';
const site = seedSite(), none = new URLSearchParams();
const make = (input, id) => ({ ...cleanProduct(input), id, slug: input.slug, revision: 1, createdAt: '', updatedAt: '', createdBy: 'x', updatedBy: 'x' });
const coffee = make({ brand: 'local-aroi', slug: 'example-coffee', name: 'Example Hill Coffee', nameTh: 'กาแฟตัวอย่าง', category: 'coffee-tea', community: 'Ban Tua Yang', supplier: 'PRIVATE SUPPLIER', notes: 'PRIVATE NOTE', status: 'active', website: 'published', selling: 'both', fulfilment: ['delivery'], attributes: { netWeight: '250 g' }, variants: [{ sku: 'EX-1', label: '250 g', price: 280, promoPrice: 250 }, { sku: 'EX-2', label: '500 g', price: 520 }], listings: [{ platform: 'shopee', url: 'https://example.test/s', status: 'active', visible: true }, { platform: 'lazada', url: 'https://example.test/l', status: 'paused', visible: true }] }, 'P1');
const tote = make({ brand: 'local-alot', slug: 'example-tote', name: 'Example Tote', category: 'textiles', status: 'active', website: 'published', selling: 'direct', fulfilment: ['office'], variants: [{ sku: 'EX-3', label: 'Indigo', price: 690 }] }, 'P2');
const shop = { products: [publicProduct(coffee, { [coffee.variants[0].id]: 2, [coffee.variants[1].id]: 30 }), publicProduct(tote, {})] };
const ctx = (more = {}) => ({ site, today: '2026-12-22', base: '/site', origin: 'https://example.invalid', indexable: false, shop, ...more });
const page = (path, q = none, more) => renderSite(ctx(more), path, q);

const index = page(['shop']);
assert.equal(index.status, 200);
assert.ok(index.html.includes('Local Aroi') && index.html.includes('Local Alot'), 'both brands share one shop');
assert.ok(index.html.includes('/site/shop/product/example-coffee'));
assert.ok(index.html.includes('noindex'), 'the preview shop is never indexed');
const aroi = page(['shop', 'local-aroi']);
assert.ok(aroi.html.includes('Example Hill Coffee') && !aroi.html.includes('Example Tote'), 'brand pages are scoped');
for (const [slug, product, other] of [['food','Example Hill Coffee','Example Tote'], ['goods','Example Tote','Example Hill Coffee']]) {
  const brandSite = {...site,pages:[{slug,published:true,sections:[[{type:'text',text:'Maker story test'}]]}]};
  const html = page([slug],none,{site:brandSite,base:''}).html;
  assert.ok(html.includes(product) && !html.includes(other));
  assert.ok(html.includes('Maker story test') && html.indexOf(product)<html.indexOf('Maker story test'));
  assert.ok(!html.includes('name="guests"'));
  const blank = page([slug],none,{shop:{products:[]}}).html;
  assert.ok(blank.includes('Ask for a quote') && !blank.includes('class="panel trip-card shop-card"'));
}
const enquiryShop = {products:[{...shop.products[0],selling:'enquiry',listings:[]}]};
const enquiry = page(['shop','product','example-coffee'], none, {shop:enquiryShop}).html;
assert.ok(enquiry.includes('data-chat-draft') && !enquiry.includes('฿250') && !enquiry.includes('Only a few left'));
const detail = page(['shop', 'product', 'example-coffee']);
assert.equal(detail.status, 200);
for (const secret of ['PRIVATE SUPPLIER', 'PRIVATE NOTE', 'EX-1', '>30<']) assert.ok(!detail.html.includes(secret), 'no private detail: ' + secret);
assert.ok(detail.html.includes('Only a few left'), 'low stock reads as a few left, never the exact count');
assert.ok(detail.html.includes('https://example.test/s') && !detail.html.includes('https://example.test/l'), 'only active marketplace links');
assert.ok(detail.html.includes('฿250') && detail.html.includes('฿280'), 'promotion shown against the regular price');
assert.ok(/being prepared/.test(detail.html), 'never claims online checkout that is not switched on');
const th = page(['shop', 'product', 'example-coffee'], new URLSearchParams('lang=th'));
// Thai words carry line-break marks (lib/website/thai/wrap.ts); the wording is checked without them.
const thText = th.html.replace(/<\/?la-[tw]>|<wbr>/g, "");
assert.ok(thText.includes('กาแฟตัวอย่าง') && thText.includes('ซื้อสินค้านี้ได้ที่'), 'Thai page');
const soldOut = page(['shop', 'product', 'example-tote']);
assert.ok(soldOut.html.includes('Sold out'));
const gone = page(['shop', 'product', 'no-longer-made']);
assert.equal(gone.status, 404);
assert.ok(gone.html.includes('Browse the shop'), 'an old reorder code still gets a way on');
assert.equal(renderSite({ ...ctx(), shop: undefined }, ['shop'], none).status, 404, 'without shop data (public host) the address does not exist');
const empty = page(['shop'], none, { shop: { products: [] } });
assert.ok(empty.html.includes('coming soon'));
if (process.env.SHOP_SNAPSHOTS) { fs.mkdirSync(process.env.SHOP_SNAPSHOTS, { recursive: true }); for (const [name, r] of Object.entries({ index, aroi, detail, th, gone })) fs.writeFileSync(process.env.SHOP_SNAPSHOTS + '/' + name + '.html', r.html); }
console.log('PASS commerce shop: shared storefront for both brands, brand scoping, private fields hidden, approximate stock, active marketplace links only, honest checkout wording, Thai, sold-out and missing-product fallbacks, preview-only route.');
