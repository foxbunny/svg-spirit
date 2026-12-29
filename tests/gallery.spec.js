import {
	addSprites, expect, gallery, graphic, openEditor, pickFiles, svgFile, test, tiles, toolbar, toolbarButton,
} from './fixtures.js'

test.beforeEach(async ({page}) => {
	await page.goto('/')
})

async function dragOnto(target, items) {
	return target.evaluate((element, items) => {
		const dataTransfer = new DataTransfer()
		for (const item of items) {
			if (typeof item === 'string') dataTransfer.setData('text/plain', item)
			else dataTransfer.items.add(new File([item.content], item.name, {type: item.type}))
		}
		return ['dragover', 'drop'].map(type => {
			const event = new DragEvent(type, {bubbles: true, cancelable: true, dataTransfer})
			element.dispatchEvent(event)
			return event.defaultPrevented
		})
	}, items)
}

test('accepts file drops on the empty workspace and existing sprites', async ({page}) => {
	const heading = page.getByRole('heading', {name: 'Create an SVG spritesheet'})
	expect(await dragOnto(heading, [{name: 'arrow.SVG', content: graphic()}])).toEqual([true, true])
	await expect(tiles(page)).toHaveText(['arrow'])

	expect(await dragOnto(tiles(page).first(), [
		{name: 'arrow.svg', content: graphic(), type: 'image/svg+xml'},
		{name: 'broken.svg', content: '<svg><path></svg>'},
		{name: 'notes.txt', content: 'notes', type: 'text/plain'},
	])).toEqual([true, true])
	await expect(tiles(page)).toHaveText(['arrow', 'arrow-2'])
	await expect(page.getByText('Imported 1 of 2 SVGs.')).toBeVisible()
	await expect(page.getByText('broken.svg:')).toBeVisible()
})

test('ignores dragged text and explains drops without SVG files', async ({page}) => {
	const workspace = page.getByRole('main')
	expect(await dragOnto(workspace, ['arrow.svg'])).toEqual([false, false])
	expect(await dragOnto(workspace, [{name: 'notes.txt', content: 'notes'}])).toEqual([true, true])
	await expect(page.getByText('Drop one or more SVG files.')).toBeVisible()
	await expect(tiles(page)).toHaveCount(0)
})

test('imports a mixed batch and keeps both copies of a duplicate filename', async ({page}) => {
	const intro = page.getByRole('heading', {name: 'Create an SVG spritesheet'})
	await expect(intro).toBeVisible()
	await expect(toolbarButton(page, 'Save project')).toBeDisabled()
	await expect(toolbarButton(page, 'Delete selected')).toBeDisabled()

	const multiple = await pickFiles(page, page.getByRole('main').getByRole('button', {name: 'Add SVGs'}), [
		svgFile('arrow left.svg'),
		svgFile('broken.svg', '<svg><path></svg>'),
		svgFile('arrow left.SVG', graphic('<circle cx="12" cy="12" r="10" fill="blue"/>')),
	])
	expect(multiple).toBe(true)
	await expect(intro).toBeHidden()
	await expect(tiles(page)).toHaveText(['arrow-left', 'arrow-left-2'])
	await expect(page.getByText('Imported 2 of 3 SVGs.')).toBeVisible()
	await expect(page.getByText('broken.svg:', {exact: false})).toBeVisible()
	await expect(page.getByText('arrow left.SVG was added as arrow-left-2.')).toBeVisible()
	await expect(page.getByText('2 sprites', {exact: true})).toBeVisible()
	await expect.poll(() => gallery(page).locator('.icon use').first().evaluate(use => use.getBBox().width)).toBeGreaterThan(0)
})

test('reports when current name edits would give an added sprite a duplicate ID', async ({page}) => {
	await addSprites(page, svgFile('arrow.svg'))
	await expect(tiles(page)).toHaveText(['arrow'])
	const dialog = await openEditor(page, 'Name editor')
	await dialog.getByLabel('Prefix', {exact: true}).fill('pre-')
	await dialog.getByRole('button', {name: 'Apply'}).click()
	await addSprites(page, [svgFile('pre-arrow.svg'), svgFile('pre-pin.svg')])
	await expect(tiles(page)).toHaveText(['arrow', 'pin'])
	await expect(page.getByText('pre-arrow.svg:', {exact: false})).toContainText('duplicate symbol "arrow"')
})

test('keeps selection attached to each sprite during deletion and later imports', async ({page}) => {
	await addSprites(page, [svgFile('a.svg'), svgFile('b.svg')])
	await expect(tiles(page)).toHaveText(['a', 'b'])
	const first = gallery(page).getByRole('checkbox', {name: 'a', exact: true})
	await first.focus()
	await first.press('Space')
	await expect(first).toBeChecked()
	await expect(page.getByText('1 selected', {exact: true})).toBeVisible()
	await toolbarButton(page, 'Delete selected').click()

	await expect(tiles(page)).toHaveText(['b'])
	await expect(gallery(page).getByRole('checkbox', {name: 'b', exact: true})).not.toBeChecked()
	await expect(toolbarButton(page, 'Delete selected')).toBeDisabled()
	await addSprites(page, svgFile('c.svg'))
	await expect(tiles(page)).toHaveText(['b', 'c'])

	await toolbarButton(page, 'Select all').click()
	await expect(page.getByText('2 selected', {exact: true})).toBeVisible()
	await expect(toolbarButton(page, 'Select all')).toBeDisabled()
	await toolbarButton(page, 'Clear selection').click()
	await expect(gallery(page).getByRole('checkbox', {checked: true})).toHaveCount(0)
	await expect(toolbarButton(page, 'Clear selection')).toBeDisabled()

	await toolbarButton(page, 'Select all').click()
	await toolbarButton(page, 'Delete selected').click()
	await expect(tiles(page)).toHaveCount(0)
	await expect(page.getByRole('heading', {name: 'Create an SVG spritesheet'})).toBeVisible()
})

test('remembers the toolbar label preference in this browser', async ({page}) => {
	await toolbarButton(page, 'Hide labels').click()
	await expect(toolbar(page)).toHaveAttribute('data-nolabel', '')
	await page.reload()
	await expect(toolbarButton(page, 'Show labels')).toBeVisible()
	await toolbarButton(page, 'Show labels').click()
	await expect(toolbar(page)).not.toHaveAttribute('data-nolabel', '')
	await expect(toolbarButton(page, 'Hide labels')).toBeVisible()
})

test('keeps the original logo visible when the toolbar has little vertical space', async ({page}) => {
	const {width} = page.viewportSize()
	await page.setViewportSize({width, height: 540})
	const heading = toolbar(page).getByRole('heading', {name: 'SVG Spirit'})
	const logo = heading.locator('img')
	await expect(logo).toBeInViewport({ratio: 1})
	await expect.poll(() => logo.evaluate(image => image.naturalWidth)).toBeGreaterThan(0)
	expect((await heading.boundingBox()).height).toBeGreaterThanOrEqual(32)

	await toolbarButton(page, 'Hide labels').click()
	await toolbar(page).evaluate(sidebar => sidebar.scrollTo(0, 0))
	await page.evaluate(() => window.scrollTo(0, 0))
	await expect(logo).toBeInViewport({ratio: 1})
	expect((await heading.boundingBox()).height).toBeGreaterThanOrEqual(32)
})
