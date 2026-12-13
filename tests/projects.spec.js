import {fileURLToPath} from 'node:url'
import {
	addSprites, expect, graphic, nextConfirmation, openEditor, openProject, projectFile, saveProject,
	svgFile, test, tiles, toolbarButton,
} from './fixtures.js'

test.beforeEach(async ({page}) => {
	await page.goto('/')
})

test('saves original artwork and all edit settings, then reopens and restores the file', async ({page}) => {
	const source = graphic()
	const data = {
		sprites: {pin: {content: source}},
		nameEditList: [['ap', 'map-', '']],
		colorEditMap: [['red', 'blue']],
		strokeEditMap: [['2', '4']],
		variableMap: [['--accent', 'orange'], ['--width', '3']],
	}
	expect(await openProject(page, projectFile(data))).toBe(false)
	await expect(tiles(page)).toHaveText(['map-pin'])
	const stroke = await openEditor(page, 'Stroke editor')
	await expect(stroke.getByLabel('Replacement')).toHaveValue('4')
	await stroke.getByLabel('Replacement').fill('5')
	await stroke.getByRole('button', {name: 'Apply'}).click()

	const saved = await saveProject(page)
	expect(JSON.parse(saved)).toEqual({...data, strokeEditMap: [['2', '5']]})
	await toolbarButton(page, 'New').click()
	await expect(tiles(page)).toHaveCount(0)
	await expect(toolbarButton(page, 'Save project')).toBeDisabled()

	await openProject(page, projectFile(saved, 'saved.json'))
	await expect(tiles(page)).toHaveText(['map-pin'])
	await page.reload()
	await expect(tiles(page)).toHaveText(['map-pin'])
	await expect((await openEditor(page, 'Stroke editor')).getByLabel('Replacement')).toHaveValue('5')
	await page.getByRole('button', {name: 'Cancel'}).click()
	const variables = await openEditor(page, 'Variable editor')
	await expect(variables.getByRole('textbox', {name: 'Name', exact: true}).nth(0)).toHaveValue('--accent')
	await expect(variables.getByRole('textbox', {name: 'Name', exact: true}).nth(1)).toHaveValue('--width')
})

test('keeps current work when replacement is canceled or project validation fails', async ({page}) => {
	await addSprites(page, svgFile('current.svg'))
	await expect(tiles(page)).toHaveText(['current'])

	const invalid = projectFile({sprites: {other: {content: graphic()}, broken: null}}, 'invalid.json')
	await openProject(page, invalid)
	await expect(page.getByText('Could not open invalid.json.', {exact: false})).toBeVisible()
	await expect(tiles(page)).toHaveText(['current'])
	await addSprites(page, svgFile('new-icon.svg'))
	await expect(tiles(page)).toHaveText(['current', 'new-icon'])

	const another = projectFile({sprites: {other: {content: graphic()}}}, 'different.json')
	const canceled = nextConfirmation(page, false)
	await openProject(page, another)
	await canceled
	await expect(page.getByText('Kept the current project.')).toBeVisible()
	await expect(tiles(page)).toHaveText(['current', 'new-icon'])

	const accepted = nextConfirmation(page, true)
	await openProject(page, another)
	await accepted
	await expect(tiles(page)).toHaveText(['other'])
	await page.reload()
	await expect(tiles(page)).toHaveText(['other'])

	const startNew = nextConfirmation(page, true)
	await toolbarButton(page, 'New').click()
	await startNew
	await expect(tiles(page)).toHaveCount(0)
	await page.reload()
	await expect(page.getByRole('heading', {name: 'Create an SVG spritesheet'})).toBeVisible()
})

test('opens bundled and older projects and reports adjusted legacy names', async ({page}) => {
	const bundled = fileURLToPath(new URL('../svgspirit-project.json', import.meta.url))
	await openProject(page, bundled)
	await expect(tiles(page)).toHaveCount(15)
	await expect(page.getByText('Opened svgspirit-project.json.')).toBeVisible()

	await openProject(page, projectFile({sprites: {'old pin': {content: graphic()}}}, 'older.json'))
	await expect(tiles(page)).toHaveText(['old-pin'])
	await expect(page.getByText('old pin was renamed to old-pin.', {exact: false})).toBeVisible()
	const saved = JSON.parse(await saveProject(page))
	expect(saved.strokeEditMap).toEqual([])
	expect(Object.keys(saved.sprites)).toEqual(['old-pin'])
})

test('recovers from a corrupt autosave by opening a backed-up project', async ({page}) => {
	await page.evaluate(() => localStorage.setItem('lastProject', '{ invalid'))
	await page.reload()
	await expect(page.getByText('Could not restore the autosaved project.', {exact: false})).toBeVisible()
	await expect(toolbarButton(page, 'Save project')).toBeDisabled()
	await openProject(page, projectFile({sprites: {recovered: {content: graphic()}}}))
	await expect(tiles(page)).toHaveText(['recovered'])
	await page.reload()
	await expect(tiles(page)).toHaveText(['recovered'])
})

test('offers a manual backup when browser autosave is unavailable', async ({page}) => {
	await page.addInitScript(() => {
		const setItem = Storage.prototype.setItem
		Storage.prototype.setItem = function (key, value) {
			if (key === 'lastProject') throw new DOMException('Storage is full', 'QuotaExceededError')
			return setItem.call(this, key, value)
		}
	})
	await page.reload()
	await addSprites(page, svgFile('backup.svg'))
	await expect(page.getByText('Autosave is unavailable. Use Save project to keep a copy.')).toBeVisible()
	const saved = JSON.parse(await saveProject(page))
	expect(saved.sprites.backup.content).toBe(graphic())
})
