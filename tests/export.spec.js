import {addSprites, expect, exportSvg, graphic, svgFile, svgNamespace, test, tiles} from './fixtures.js'

test.beforeEach(async ({page}) => {
	await page.goto('/')
})

test('exports unique symbols and local references while preserving static SVG artwork', async ({page}) => {
	const gradient = color => '<defs><linearGradient id="paint"><stop stop-color="' + color
		+ '"/></linearGradient></defs><rect width="24" height="24" fill="url(#paint)"/>'
	const staticStyle = '<style>.outline { fill: orange }</style><a href="#outside">'
		+ '<svg viewBox="0 0 12 12"><circle class="outline" cx="6" cy="6" r="6"/></svg></a>'
	const embedded = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/nxoAAAAASUVORK5CYII='
	await addSprites(page, [
		svgFile('red.svg', graphic(gradient('red'))),
		svgFile('blue.svg', graphic(gradient('blue'))),
		svgFile('inherited.svg', graphic('<g fill="green"><rect width="24" height="24"/></g>', 'width="24" height="24" stroke="purple"')),
		svgFile('badge.svg', graphic(staticStyle)),
		svgFile('image.svg', graphic('<image width="24" height="24" href="' + embedded + '"/>')),
		svgFile('affinity.svg', graphic('<rect id="Artboard1" width="24" height="24" fill="white"/>'
			+ '<rect id="Icon" width="8" height="8" fill="green"/>', 'viewBox="0 0 24 24" xmlns:serif="http://www.serif.com/"')),
		svgFile('animated.svg', graphic('<rect width="24" height="24"><animate attributeName="width" to="12" dur="1s"/></rect>')),
	])
	await expect(tiles(page)).toHaveText(['red', 'blue', 'inherited', 'badge', 'image', 'affinity'])
	await expect(page.getByText('Unsupported SVG element <animate>.', {exact: false})).toBeVisible()
	const output = await exportSvg(page)
	const sheet = await page.evaluate(text => {
		const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
		const find = name => doc.getElementById(name)
		return {
			symbolIds: Array.from(doc.querySelectorAll('defs > symbol'), node => node.id),
			ids: Array.from(doc.querySelectorAll('[id]'), node => node.id),
			paints: ['red', 'blue'].map(name => {
				const symbol = find(name)
				return {
					id: symbol.querySelector('linearGradient').id,
					stop: symbol.querySelector('stop').getAttribute('stop-color'),
					reference: symbol.querySelector('rect').getAttribute('fill'),
				}
			}),
			viewBox: find('inherited').getAttribute('viewBox'),
			stroke: find('inherited').getAttribute('stroke'),
			groupFill: find('inherited').querySelector('g').getAttribute('fill'),
			rectFill: find('inherited').querySelector('rect').getAttribute('fill'),
			circles: find('badge').querySelectorAll('circle').length,
			circleFill: find('badge').querySelector('circle').style.fill,
			link: find('badge').querySelector('a').getAttribute('href'),
			image: find('image').querySelector('image').getAttribute('href'),
			affinityFills: Array.from(find('affinity').querySelectorAll('rect'), node => node.getAttribute('fill')),
		}
	}, output)
	expect(sheet.symbolIds).toEqual(['red', 'blue', 'inherited', 'badge', 'image', 'affinity'])
	expect(new Set(sheet.ids).size).toBe(sheet.ids.length)
	for (const [index, color] of ['red', 'blue'].entries()) {
		expect(sheet.paints[index]).toEqual({
			id: expect.any(String),
			stop: color,
			reference: 'url(#' + sheet.paints[index].id + ')',
		})
	}
	expect(sheet).toMatchObject({
		viewBox: '0 0 24 24', stroke: 'purple', groupFill: 'green', rectFill: null,
		circles: 1, circleFill: 'orange', link: null, image: embedded, affinityFills: ['green'],
	})
})

test('renders a downloaded symbol from a same-site use reference', async ({page}) => {
	await addSprites(page, svgFile('trail-pin.svg'))
	await expect(tiles(page)).toHaveText(['trail-pin'])
	const output = await exportSvg(page)
	await page.route('**/spritesheet.svg', route => route.fulfill({contentType: 'image/svg+xml', body: output}))
	await page.route('**/consumer.html', route => route.fulfill({
		contentType: 'text/html',
		body: '<!doctype html><svg xmlns="' + svgNamespace + '" width="24" height="24">'
			+ '<use href="spritesheet.svg#trail-pin"></use></svg>',
	}))
	await page.goto('/consumer.html')
	await expect.poll(() => page.locator('use').evaluate(use => use.getBBox().width)).toBe(24)
})
