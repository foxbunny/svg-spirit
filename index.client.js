import {buildSpritesheet, parseSprite, validReplacement, validVariable} from './svg.js'
import {editName, emptyProject, nameFromFile, readProject, serializeProject, symbolNames, validateSymbolName} from './project.js'

const sidebar = document.getElementById('sidebar')
const workspace = document.getElementById('workspace')
const intro = document.getElementById('intro')
const spriteList = document.getElementById('sprite-list')
const downloadLink = document.getElementById('download-spritesheet')
const status = document.getElementById('project-status')
const storageStatus = document.getElementById('storage-status')
const selectionStatus = document.getElementById('selection-status')
const previewStyle = document.getElementById('custom-styles').sheet.cssRules[0].style
const spriteTemplate = document.getElementById('sprite-template').content.firstElementChild
const spritePicker = document.getElementById('sprite-picker')
const projectPicker = document.getElementById('project-picker')
const rows = new Map()
const selection = new Set()
let project = emptyProject()
let revision = 0
let openRequest = 0
let backedUp = true
let spritesheetUrl

function message(text = '') {
	status.textContent = text
}

function indicateStorageIssue(text = '') {
	storageStatus.textContent = text
}

function showDialogError(dialog, text = '') {
	const error = dialog.querySelector('.editor-error')
	error.textContent = text
	error.hidden = !text
}

function wireEditor(action, setup) {
	const dialog = document.getElementById(action)
	const form = dialog.querySelector('form')
	const open = setup(dialog, form)
	dialog.querySelector('.close').addEventListener('click', () => dialog.close())
	return () => {
		showDialogError(dialog)
		open()
		dialog.showModal()
	}
}

function appendRow(list, template, focusSelector) {
	const row = template.cloneNode(true)
	list.append(row)
	if (focusSelector) row.querySelector(focusSelector).focus()
	return row
}

function removeRow(event, list, addButton, onRemove) {
	const button = event.target.closest('fieldset button')
	if (!button) return
	const row = button.closest('fieldset')
	const next = row.nextElementSibling || row.previousElementSibling
	row.remove()
	const nextFocus = next?.querySelector('button') || addButton
	nextFocus.focus()
	onRemove?.()
}

const openNameEditor = wireEditor('name-editor', (dialog, form) => {
	const list = form.querySelector('.edit-list')
	const template = list.firstElementChild.cloneNode(true)
	const addButton = form.querySelector('.add-edit')
	const test = dialog.querySelector('.name-test')
	const result = dialog.querySelector('.test-result')

	function setLabels(row) {
		const action = row.elements.action.value
		row.querySelector('[data-parameter="first"]').textContent =
			action === 'rp' ? 'Search for' : action.endsWith('p') ? 'Prefix' : 'Suffix'
		row.elements.param2.closest('label').hidden = action !== 'rp'
	}

	function getEdits() {
		return [...list.children].map(row => [
			row.elements.action.value, row.elements.param1.value, row.elements.param2.value,
		]).filter(([, parameter]) => parameter)
	}

	function updateTest() {
		result.value = editName(test.value, getEdits())
	}

	addButton.addEventListener('click', () => {
		setLabels(appendRow(list, template, 'select'))
		updateTest()
	})
	list.addEventListener('click', event => removeRow(event, list, addButton, updateTest))
	dialog.addEventListener('input', updateTest)
	list.addEventListener('change', event => {
		if (event.target.name === 'action') setLabels(event.target.closest('fieldset'))
		updateTest()
	})
	form.addEventListener('submit', event => {
		event.preventDefault()
		const edits = getEdits()
		let names
		try {
			names = symbolNames(project.sprites, edits)
		} catch (error) {
			showDialogError(dialog, error.message)
			return
		}
		project.nameEdits = edits
		dialog.close()
		projectChanged(names)
	})

	return () => {
		list.replaceChildren()
		for (const [action, first, second] of project.nameEdits.length ? project.nameEdits : [['sp', '', '']]) {
			const row = appendRow(list, template)
			row.elements.action.value = action
			row.elements.param1.value = first
			row.elements.param2.value = second
			setLabels(row)
		}
		test.value = project.sprites.keys().next().value ?? 'sprite-name'
		updateTest()
	}
})

function attributeEditor(action, attribute, stateKey, property) {
	return wireEditor(action, (dialog, form) => {
		const list = form.querySelector('[data-replacements]')
		const template = list.firstElementChild.cloneNode(true)
		form.addEventListener('submit', event => {
			event.preventDefault()
			// Retain saved rules for values that are absent from the current sprite list.
			const edits = new Map(project[stateKey])
			for (const row of list.children) {
				const original = row.elements.original.value
				const value = row.elements.replacement.value.trim()
				if (value && !validReplacement(property, value)) {
					showDialogError(dialog, 'Enter a valid replacement for "' + original + '".')
					row.elements.replacement.focus()
					return
				}
				if (value) edits.set(original, value)
				else edits.delete(original)
			}
			project[stateKey] = edits
			dialog.close()
			projectChanged()
		})
		return () => {
			const values = new Set()
			for (const sprite of project.sprites.values()) {
				for (const value of sprite[attribute]) values.add(value)
			}
			list.replaceChildren()
			for (const original of values) {
				const row = appendRow(list, template)
				row.elements.original.value = original
				row.elements.replacement.value = project[stateKey].get(original) ?? ''
				const swatch = row.querySelector('.color-swatch')
				if (swatch) swatch.style.backgroundColor = original
			}
			const empty = form.querySelector('.editor-empty')
			empty.hidden = values.size > 0
			form.querySelector('[type="submit"]').disabled = !values.size
		}
	})
}

const openColorEditor = attributeEditor('color-editor', 'colors', 'colorEdits', 'fill')
const openStrokeEditor = attributeEditor('stroke-editor', 'strokes', 'strokeEdits', 'stroke-width')

const openVariableEditor = wireEditor('variable-editor', (dialog, form) => {
	const list = form.querySelector('.variable-list')
	const template = list.firstElementChild.cloneNode(true)
	const addButton = form.querySelector('.add-variable')
	addButton.addEventListener('click', () => appendRow(list, template, '[name=name]'))
	list.addEventListener('click', event => removeRow(event, list, addButton))
	form.addEventListener('submit', event => {
		event.preventDefault()
		const variables = new Map()
		for (const row of list.children) {
			const name = row.elements.namedItem('name').value.trim()
			const value = row.elements.value.value.trim()
			if (!name && !value) continue
			if (!validVariable(name, value) || variables.has(name)) {
				showDialogError(dialog, 'Enter a unique CSS custom property such as --accent and a valid color or stroke value.')
				row.elements.namedItem('name').focus()
				return
			}
			variables.set(name, value)
		}
		project.variables = variables
		dialog.close()
		updatePreviewVariables()
		backedUp = false
		persistProject()
	})
	return () => {
		list.replaceChildren()
		for (const [name, value] of project.variables.size ? project.variables : [['', '']]) {
			const row = appendRow(list, template)
			row.elements.namedItem('name').value = name
			row.elements.value.value = value
		}
	}
})

function updatePreviewVariables() {
	previewStyle.cssText = ''
	for (const [name, value] of project.variables) previewStyle.setProperty(name, value)
}

function hasProject() {
	return Boolean(project.sprites.size || project.nameEdits.length || project.colorEdits.size
		|| project.strokeEdits.size || project.variables.size)
}

function updateControls() {
	const states = {
		'new-project': hasProject(),
		'save-project': hasProject(),
		'select-all': selection.size < project.sprites.size,
		'deselect-all': selection.size > 0,
		'delete-selection': selection.size > 0,
		'name-editor': project.sprites.size > 0,
		'color-editor': project.sprites.size > 0,
		'stroke-editor': project.sprites.size > 0,
		'variable-editor': project.sprites.size > 0,
	}
	for (const [action, enabled] of Object.entries(states)) {
		sidebar.querySelector('[data-action="' + action + '"]').disabled = !enabled
	}
	selectionStatus.hidden = !project.sprites.size
	selectionStatus.textContent = selection.size ? selection.size + ' selected' : project.sprites.size + (project.sprites.size === 1 ? ' sprite' : ' sprites')
}

function updateSelection() {
	for (const [name, row] of rows) row.querySelector('input').checked = selection.has(name)
	updateControls()
}

function selectAll() {
	for (const name of project.sprites.keys()) selection.add(name)
	updateSelection()
}

function clearSelection() {
	selection.clear()
	updateSelection()
}

function deleteSelection() {
	const count = selection.size
	for (const name of selection) project.sprites.delete(name)
	selection.clear()
	projectChanged()
	message('Deleted ' + count + (count === 1 ? ' sprite.' : ' sprites.'))
	const nextFocus = spriteList.querySelector('input') || intro.querySelector('[data-action="add-sprites"]')
	nextFocus.focus()
}

function render(names = symbolNames(project.sprites, project.nameEdits)) {
	intro.hidden = names.size > 0
	spriteList.hidden = !names.size

	const previousUrl = spritesheetUrl
	spritesheetUrl = names.size ? URL.createObjectURL(new Blob([
		buildSpritesheet(project.sprites, names, project.colorEdits, project.strokeEdits),
	], {type: 'image/svg+xml'})) : undefined

	for (const [name, row] of rows) {
		if (names.has(name)) continue
		row.remove()
		rows.delete(name)
	}

	let position = spriteList.firstElementChild
	for (const [name, outputName] of names) {
		let row = rows.get(name)
		if (!row) {
			row = spriteTemplate.cloneNode(true)
			row.querySelector('input').value = name
			rows.set(name, row)
		}
		if (row !== position) spriteList.insertBefore(row, position)
		position = row.nextElementSibling
		row.querySelector('.icon use').setAttribute('href', spritesheetUrl + '#' + encodeURIComponent(outputName))
		row.querySelector('.label').textContent = outputName
	}

	if (spritesheetUrl) downloadLink.href = spritesheetUrl
	else downloadLink.removeAttribute('href')
	if (previousUrl) URL.revokeObjectURL(previousUrl)
	updateSelection()
}

function persistProject() {
	try {
		localStorage.setItem('lastProject', serializeProject(project))
		indicateStorageIssue()
	} catch {
		indicateStorageIssue('Autosave is unavailable. Use Save project to keep a copy.')
	}
}

function projectChanged(names) {
	render(names)
	backedUp = false
	persistProject()
}

function replaceProject(next) {
	project = next
	revision++
	openRequest++
	selection.clear()
	updatePreviewVariables()
	projectChanged()
}

function confirmReplacement() {
	return backedUp || !hasProject() || confirm('Replace the current project? Save a project file first if you want to keep a copy.')
}

function newProject() {
	if (!confirmReplacement()) return
	replaceProject(emptyProject())
	backedUp = true
	message('Started a new project.')
	intro.querySelector('[data-action="add-sprites"]').focus()
}

function saveProject() {
	const url = URL.createObjectURL(new Blob([serializeProject(project)], {type: 'application/json'}))
	const download = document.createElement('a')
	download.href = url
	download.download = 'svgspirit-project.json'
	document.body.append(download)
	download.click()
	download.remove()
	// Allow the browser time to start reading the file before releasing its URL.
	setTimeout(() => URL.revokeObjectURL(url), 30_000)
	backedUp = true
}

function pickFile(picker) {
	picker.value = ''
	picker.click()
}

async function openProject() {
	const [file] = projectPicker.files
	if (!file) return
	const request = ++openRequest
	message('Opening ' + file.name + '…')
	try {
		const loaded = readProject(await file.text())
		if (request !== openRequest) return
		if (!confirmReplacement()) {
			message('Kept the current project.')
			return
		}
		replaceProject(loaded.project)
		backedUp = !loaded.renamed.length
		message(['Opened ' + file.name + '.', ...loaded.renamed].join('\n'))
	} catch (error) {
		if (request === openRequest) message('Could not open ' + file.name + '. ' + error.message)
	}
}

async function addSprites(files) {
	if (!files.length) return
	const startingRevision = revision
	message('Importing ' + files.length + (files.length === 1 ? ' SVG…' : ' SVGs…'))
	const results = await Promise.allSettled(files.map(async file => parseSprite(await file.text())))
	if (revision !== startingRevision) return

	const names = symbolNames(project.sprites, project.nameEdits)
	const usedNames = new Set(names.values())
	const details = []
	let imported = 0
	for (const [index, result] of results.entries()) {
		const file = files[index]
		if (result.status === 'rejected') {
			details.push(file.name + ': ' + result.reason.message)
			continue
		}
		const base = nameFromFile(file.name)
		let name = base
		for (let number = 2; project.sprites.has(name); number++) name = base + '-' + number
		const output = editName(name, project.nameEdits)
		try {
			validateSymbolName(output)
			if (usedNames.has(output)) throw new Error('The current name edits produce a duplicate symbol "' + output + '".')
		} catch (error) {
			details.push(file.name + ': ' + error.message)
			continue
		}

		project.sprites.set(name, result.value)
		names.set(name, output)
		usedNames.add(output)
		imported++
		if (name !== file.name.replace(/\.svg$/i, '')) details.push(file.name + ' was added as ' + name + '.')
	}
	if (imported) projectChanged(names)
	message(['Imported ' + imported + ' of ' + files.length + (files.length === 1 ? ' SVG.' : ' SVGs.'), ...details].join('\n'))
}

function setToolbarLabels(hidden) {
	sidebar.toggleAttribute('data-nolabel', hidden)
	const toggle = sidebar.querySelector('[data-action="toggle-labels"]')
	toggle.querySelector('span').textContent = hidden ? 'Show labels' : 'Hide labels'
}

function toggleToolbarLabels() {
	const hidden = !sidebar.hasAttribute('data-nolabel')
	setToolbarLabels(hidden)
	try {
		localStorage.setItem('nolabel', String(hidden))
	} catch {
		// The toolbar still toggles when preferences cannot be stored.
	}
}

const actions = {
	'add-sprites': () => pickFile(spritePicker),
	'select-all': selectAll,
	'deselect-all': clearSelection,
	'delete-selection': deleteSelection,
	'new-project': newProject,
	'open-project': () => pickFile(projectPicker),
	'save-project': saveProject,
	'toggle-labels': toggleToolbarLabels,
	'name-editor': openNameEditor,
	'color-editor': openColorEditor,
	'stroke-editor': openStrokeEditor,
	'variable-editor': openVariableEditor,
}

document.body.addEventListener('click', event => {
	const button = event.target.closest('button[data-action]')
	if (button && !button.disabled) actions[button.dataset.action]?.()
})
spriteList.addEventListener('change', event => {
	const checkbox = event.target
	if (checkbox.checked) selection.add(checkbox.value)
	else selection.delete(checkbox.value)
	updateControls()
})
workspace.addEventListener('dragover', event => {
	if (!event.dataTransfer?.types.includes('Files')) return
	event.preventDefault()
	event.dataTransfer.dropEffect = 'copy'
})
workspace.addEventListener('drop', event => {
	if (!event.dataTransfer?.files.length) return
	event.preventDefault()
	const files = [...event.dataTransfer.files].filter(file => /\.svg$/i.test(file.name) || file.type === 'image/svg+xml')
	if (files.length) addSprites(files)
	else message('Drop one or more SVG files.')
})
spritePicker.addEventListener('change', () => addSprites([...spritePicker.files]))
projectPicker.addEventListener('change', openProject)

try {
	setToolbarLabels(localStorage.getItem('nolabel') === 'true')
	const saved = localStorage.getItem('lastProject')
	if (saved) {
		try {
			const loaded = readProject(saved)
			project = loaded.project
			if (loaded.renamed.length) message(loaded.renamed.join('\n'))
			backedUp = !hasProject()
		} catch (error) {
			message('Could not restore the autosaved project. ' + error.message)
		}
	}
} catch {
	indicateStorageIssue('Autosave is unavailable. Use Save project to keep a copy.')
}
updatePreviewVariables()
render()

const viewport = window.visualViewport
if (viewport) {
	function updateDialogViewport() {
		const style = document.documentElement.style
		style.setProperty('--visible-height', viewport.height + 'px')
		style.setProperty('--visible-top', viewport.offsetTop + 'px')
	}
	viewport.addEventListener('resize', updateDialogViewport)
	viewport.addEventListener('scroll', updateDialogViewport)
	window.addEventListener('resize', updateDialogViewport)
	updateDialogViewport()
}
