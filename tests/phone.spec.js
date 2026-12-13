import {addSprites, expect, gallery, graphic, openEditor, svgFile, test, tiles, toolbarButton} from './fixtures.js'

test.beforeEach(async ({page}) => {
	await page.setViewportSize({width: 320, height: 568})
	await page.goto('/')
})

test('fits controls and sprite tiles across a narrow phone and supports touch selection', async ({page}) => {
	const button = toolbarButton(page, 'Add SVGs')
	const [picker] = await Promise.all([page.waitForEvent('filechooser'), button.tap()])
	await picker.setFiles([svgFile('pin.svg'), svgFile('dot.svg')])
	await expect(tiles(page)).toHaveText(['pin', 'dot'])

	const layout = await page.evaluate(() => {
		const workspace = document.getElementById('workspace').getBoundingClientRect()
		const toolbar = document.getElementById('sidebar').getBoundingClientRect()
		const [first, second] = document.querySelectorAll('#sprite-list li')
		return {
			noOverflow: document.documentElement.scrollWidth === document.documentElement.clientWidth,
			toolbarAboveWorkspace: workspace.top >= toolbar.bottom,
			tilesShareRow: first.offsetTop === second.offsetTop,
		}
	})
	expect(layout).toEqual({noOverflow: true, toolbarAboveWorkspace: true, tilesShareRow: true})
	expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44)
	await gallery(page).getByText('pin').tap()
	await expect(gallery(page).getByRole('checkbox', {name: 'pin', exact: true})).toBeChecked()
})

test('keeps every editor reachable and its footer visible in a short phone viewport', async ({page}) => {
	const shapes = Array.from({length: 12}, (_, index) =>
		'<rect width="24" height="24" fill="rgb(' + (index * 20) + ', 0, 0)" stroke-width="' + (index + 1) + '"/>')
	await addSprites(page, svgFile('lots-of-fields.svg', graphic(shapes.join(''))))
	await expect(tiles(page)).toHaveText(['lots-of-fields'])

	for (const name of ['Name editor', 'Color editor', 'Stroke editor', 'Variable editor']) {
		const dialog = await openEditor(page, name)
		await page.setViewportSize({width: 320, height: 340})
		const cancel = dialog.getByRole('button', {name: 'Cancel'})
		const apply = dialog.getByRole('button', {name: 'Apply'})
		await expect.poll(async () => {
			const footer = await apply.boundingBox()
			return footer.x >= 0 && footer.x + footer.width <= 320 && footer.y + footer.height <= 340
		}).toBe(true)
		await expect(cancel).toBeInViewport()
		if (name === 'Stroke editor') {
			const last = dialog.getByLabel('Replacement').last()
			await last.fill('20')
			await apply.tap()
		} else {
			await cancel.tap()
		}
		await expect(dialog).toBeHidden()
		await page.setViewportSize({width: 320, height: 568})
	}
})
