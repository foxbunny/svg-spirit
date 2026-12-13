import {addSprites, expect, exportSvg, graphic, openEditor, svgFile, test, tiles, toolbarButton} from './fixtures.js'

test.beforeEach(async ({page}) => {
	await page.goto('/')
})

test('previews a sequence of literal name rules and applies it to the gallery', async ({page}) => {
	await expect(toolbarButton(page, 'Name editor')).toBeDisabled()
	await addSprites(page, svgFile('pre-map.map-old.svg'))
	await expect(tiles(page)).toHaveText(['pre-map.map-old'])
	const dialog = await openEditor(page, 'Name editor')

	const edits = [
		['Strip prefix', 'Prefix', 'pre-'],
		['Strip suffix', 'Suffix', '-old'],
		['Add prefix', 'Prefix', 'icon-'],
		['Add suffix', 'Suffix', '-pin'],
		['Replace', 'Search for', 'map', 'trail'],
	]
	for (const [index, [action, label, value, replacement]] of edits.entries()) {
		if (index) await dialog.getByRole('button', {name: 'Add edit'}).click()
		const row = dialog.getByRole('group', {name: 'Edit', exact: true}).nth(index)
		await row.getByLabel('Action').selectOption({label: action})
		await row.getByLabel(label, {exact: true}).fill(value)
		if (replacement) await row.getByLabel('Replace with').fill(replacement)
	}
	await expect(dialog.getByLabel('Test result')).toHaveValue('icon-trail.trail-pin')
	await dialog.getByLabel('Test name').fill('pre-map.map.map-old')
	await expect(dialog.getByLabel('Test result')).toHaveValue('icon-trail.trail.trail-pin')
	await dialog.getByRole('button', {name: 'Apply'}).click()
	await expect(tiles(page)).toHaveText(['icon-trail.trail-pin'])

	const reopened = await openEditor(page, 'Name editor')
	const replacement = reopened.getByRole('group', {name: 'Edit', exact: true}).last()
	await expect(replacement.getByLabel('Replace with')).toHaveValue('trail')
	await replacement.getByRole('button', {name: 'Remove'}).click()
	await expect(reopened.getByLabel('Test result')).toHaveValue('icon-map.map-pin')
	await reopened.getByRole('button', {name: 'Cancel'}).click()
	await expect(tiles(page)).toHaveText(['icon-trail.trail-pin'])
})

test('rejects duplicate and empty symbol names and discards a canceled draft', async ({page}) => {
	await addSprites(page, [svgFile('pin.svg'), svgFile('pre-pin.svg')])
	await expect(tiles(page)).toHaveText(['pin', 'pre-pin'])
	const dialog = await openEditor(page, 'Name editor')
	await dialog.getByLabel('Prefix', {exact: true}).fill('pre-')
	await dialog.getByRole('button', {name: 'Apply'}).click()
	await expect(dialog.getByRole('alert')).toContainText('More than one sprite would be named "pin".')
	await dialog.getByLabel('Prefix', {exact: true}).fill('pin')
	await dialog.getByRole('button', {name: 'Apply'}).click()
	await expect(dialog.getByRole('alert')).toContainText('Invalid symbol name for "pin".')
	await dialog.getByRole('button', {name: 'Cancel'}).click()
	await expect(tiles(page)).toHaveText(['pin', 'pre-pin'])
	await expect((await openEditor(page, 'Name editor')).getByLabel('Prefix', {exact: true})).toHaveValue('')
})

test('applies and clears color and stroke replacements from the original SVG values', async ({page}) => {
	await addSprites(page, svgFile('map.svg'))
	await expect(tiles(page)).toHaveText(['map'])
	const color = await openEditor(page, 'Color editor')
	const red = color.getByRole('group', {name: 'Color edit'}).first()
	await expect(red.getByLabel('Original')).toHaveValue('red')
	await expect(red.locator('.color-swatch')).toHaveCSS('background-color', 'rgb(255, 0, 0)')
	await red.getByLabel('Replacement').fill('blue')
	await color.getByRole('button', {name: 'Apply'}).click()

	const stroke = await openEditor(page, 'Stroke editor')
	const width = stroke.getByLabel('Replacement')
	await width.fill('banana')
	await stroke.getByRole('button', {name: 'Apply'}).click()
	await expect(stroke.getByRole('alert')).toBeVisible()
	await width.fill('4')
	await stroke.getByRole('button', {name: 'Apply'}).click()
	let output = await exportSvg(page)
	expect(output).toContain('fill="blue"')
	expect(output).toContain('stroke-width="4"')

	await openEditor(page, 'Color editor')
	await red.getByLabel('Replacement').fill('orange')
	await color.getByRole('button', {name: 'Cancel'}).click()
	await openEditor(page, 'Color editor')
	await expect(red.getByLabel('Replacement')).toHaveValue('blue')
	await red.getByLabel('Replacement').clear()
	await color.getByRole('button', {name: 'Apply'}).click()
	await openEditor(page, 'Stroke editor')
	await width.clear()
	await stroke.getByRole('button', {name: 'Apply'}).click()

	output = await exportSvg(page)
	expect(output).toContain('fill="red"')
	expect(output).toContain('stroke-width="2"')
})

test('shows when there are no recorded stroke widths to replace', async ({page}) => {
	await addSprites(page, svgFile('outline.svg', graphic('<path d="M0 0L24 24" fill="none" stroke="gray"/>')))
	await expect(tiles(page)).toHaveText(['outline'])
	const dialog = await openEditor(page, 'Stroke editor')
	await expect(dialog.getByText('There are no stroke widths to replace.')).toBeVisible()
	await expect(dialog.getByRole('button', {name: 'Apply'})).toBeDisabled()
})

test('validates distinct custom properties and applies them to the preview only', async ({page}) => {
	await addSprites(page, svgFile('preview.svg'))
	await expect(tiles(page)).toHaveText(['preview'])
	const variables = await openEditor(page, 'Variable editor')
	const nameInputs = variables.getByRole('textbox', {name: 'Name', exact: true})
	const valueInputs = variables.getByRole('textbox', {name: 'Value', exact: true})
	const apply = variables.getByRole('button', {name: 'Apply'})
	await nameInputs.first().fill('accent')
	await valueInputs.first().fill('magenta')
	await apply.click()
	await expect(variables.getByRole('alert')).toBeVisible()

	await nameInputs.first().fill('--accent')
	await variables.getByRole('button', {name: 'Add variable'}).click()
	await nameInputs.last().fill('--accent')
	await valueInputs.last().fill('green')
	await apply.click()
	await expect(variables.getByRole('alert')).toBeVisible()
	await nameInputs.last().fill('--unused')
	await apply.click()
	await expect(variables).toBeHidden()

	const color = await openEditor(page, 'Color editor')
	await color.getByLabel('Replacement').first().fill('var(--accent, blue)')
	await color.getByRole('button', {name: 'Apply'}).click()
	const icon = page.locator('#sprite-list .icon svg')
	const previewValue = name => icon.evaluate((element, property) => getComputedStyle(element).getPropertyValue(property).trim(), name)
	expect(await previewValue('--accent')).toBe('magenta')
	expect(await previewValue('--unused')).toBe('green')

	await openEditor(page, 'Variable editor')
	await variables.getByRole('button', {name: 'Remove'}).last().click()
	await apply.click()
	expect(await previewValue('--unused')).toBe('')
	const output = await exportSvg(page)
	expect(output).toContain('var(--accent, blue)')
	expect(output).not.toContain('magenta')
})
