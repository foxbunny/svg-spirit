import {readFile} from 'node:fs/promises'
import {expect, test as base} from '@playwright/test'

export {expect}

export const test = base.extend({
	uncaughtErrors: [async ({page}, use) => {
		const errors = []
		page.on('pageerror', error => errors.push(error.message))
		await use()
		expect(errors).toEqual([])
	}, {auto: true}],
})

export const svgNamespace = 'http://www.w3.org/2000/svg'
export const box = '<rect width="24" height="24" fill="red" stroke="black" stroke-width="2"/>'

export function graphic(content = box, attributes = 'viewBox="0 0 24 24"') {
	return '<svg xmlns="' + svgNamespace + '" ' + attributes + '>' + content + '</svg>'
}

export function svgFile(name, content = graphic()) {
	return {name, mimeType: 'image/svg+xml', buffer: Buffer.from(content)}
}

export function projectFile(data, name = 'project.json') {
	return {
		name,
		mimeType: 'application/json',
		buffer: Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)),
	}
}

export const toolbar = page => page.getByRole('complementary')
export const toolbarButton = (page, name) => toolbar(page).getByRole('button', {name, exact: true})
export const gallery = page => page.getByRole('list', {name: 'Sprite list'})
export const tiles = page => page.locator('#sprite-list .label')

export async function pickFiles(page, button, files) {
	const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button.click()])
	await chooser.setFiles(files)
	return chooser.isMultiple()
}

export async function addSprites(page, files) {
	return pickFiles(page, toolbarButton(page, 'Add SVGs'), files)
}

export async function openProject(page, file) {
	return pickFiles(page, toolbarButton(page, 'Open project'), file)
}

export async function openEditor(page, name) {
	await toolbarButton(page, name).click()
	const dialog = page.getByRole('dialog', {name})
	await expect(dialog).toBeVisible()
	return dialog
}

export async function downloadFile(page, control, name) {
	const [download] = await Promise.all([page.waitForEvent('download'), control.click()])
	expect(download.suggestedFilename()).toBe(name)
	return readFile(await download.path(), 'utf8')
}

export async function exportSvg(page) {
	return downloadFile(page, page.getByRole('link', {name: 'Export SVG'}), 'spritesheet.svg')
}

export async function saveProject(page) {
	return downloadFile(page, toolbarButton(page, 'Save project'), 'svgspirit-project.json')
}

export function nextConfirmation(page, accept) {
	return page.waitForEvent('dialog').then(async dialog => {
		const details = {type: dialog.type(), message: dialog.message()}
		if (accept) await dialog.accept()
		else await dialog.dismiss()
		expect(details.type).toBe('confirm')
		expect(details.message).toContain('Replace the current project')
	})
}
