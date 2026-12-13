import {parseSprite, validReplacement, validVariable} from './svg.js'

const nameActions = {
	sp: (name, prefix) => name.startsWith(prefix) ? name.slice(prefix.length) : name,
	ss: (name, suffix) => name.endsWith(suffix) ? name.slice(0, -suffix.length) : name,
	ap: (name, prefix) => prefix + name,
	as: (name, suffix) => name + suffix,
	rp: (name, search, replacement) => name.replaceAll(search, () => replacement),
}
const validName = /^[\p{L}\p{N}_.-][\p{L}\p{M}\p{N}_.-]*$/u

export function emptyProject() {
	return {sprites: new Map(), nameEdits: [], colorEdits: new Map(), strokeEdits: new Map(), variables: new Map()}
}

export function editName(name, edits) {
	for (const [action, first, second] of edits) name = nameActions[action](name, first, second)
	return name
}

export function validateSymbolName(name) {
	if (!validName.test(name)) {
		throw new Error('A symbol name must use letters, numbers, dots, underscores or hyphens.')
	}
}

export function symbolNames(sprites, edits) {
	const names = new Map()
	const used = new Set()
	for (const name of sprites.keys()) {
		const outputName = editName(name, edits)
		try {
			validateSymbolName(outputName)
		} catch (error) {
			throw new Error('Invalid symbol name for "' + name + '". ' + error.message)
		}
		if (used.has(outputName)) throw new Error('More than one sprite would be named "' + outputName + '".')
		used.add(outputName)
		names.set(name, outputName)
	}
	return names
}

export function nameFromFile(filename) {
	return normalizeName(filename.replace(/\.svg$/i, ''))
}

function normalizeName(name) {
	return name.normalize().replace(/[^\p{L}\p{M}\p{N}_.-]+/gu, '-').replace(/^\p{M}+/u, '') || 'sprite'
}

function isRecord(value) {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readPairs(value, validate, label) {
	if (!Array.isArray(value)) throw new Error('Invalid ' + label + '.')
	const pairs = new Map()
	for (const entry of value) {
		if (!Array.isArray(entry) || entry.length !== 2 || entry.some(item => typeof item !== 'string')
			|| !validate(...entry) || pairs.has(entry[0])) throw new Error('Invalid ' + label + '.')
		pairs.set(...entry)
	}
	return pairs
}

export function readProject(json) {
	const data = JSON.parse(json)
	if (!isRecord(data) || !isRecord(data.sprites)) throw new Error('Invalid project file.')

	const project = emptyProject()
	const edits = data.nameEditList === undefined ? [] : data.nameEditList
	if (!Array.isArray(edits)) throw new Error('Invalid name edits.')
	for (const edit of edits) {
		if (!Array.isArray(edit) || edit.length < 2 || edit.length > 3 || typeof edit[0] !== 'string' || !Object.hasOwn(nameActions, edit[0])
			|| typeof edit[1] !== 'string' || !edit[1] || (edit[2] !== undefined && typeof edit[2] !== 'string')) {
			throw new Error('Invalid name edits.')
		}
		project.nameEdits.push([edit[0], edit[1], edit[2] ?? ''])
	}

	project.colorEdits = readPairs(data.colorEditMap === undefined ? [] : data.colorEditMap,
		(_, value) => validReplacement('fill', value), 'color edits')
	project.strokeEdits = readPairs(data.strokeEditMap === undefined ? [] : data.strokeEditMap,
		(_, value) => validReplacement('stroke-width', value), 'stroke edits')
	project.variables = readPairs(data.variableMap === undefined ? [] : data.variableMap, validVariable, 'variables')

	const renamed = []
	for (const [original, sprite] of Object.entries(data.sprites)) {
		if (!isRecord(sprite) || typeof sprite.content !== 'string') throw new Error('Invalid sprite "' + original + '".')
		let name = original
		if (!validName.test(editName(original, project.nameEdits))) {
			const normalized = normalizeName(original)
			if (!Object.hasOwn(data.sprites, normalized) && !project.sprites.has(normalized)
				&& validName.test(editName(normalized, project.nameEdits))) {
				name = normalized
				renamed.push(original + ' was renamed to ' + name + '.')
			}
		}
		try {
			project.sprites.set(name, parseSprite(sprite.content))
		} catch (error) {
			throw new Error(original + '.svg: ' + error.message)
		}
	}
	symbolNames(project.sprites, project.nameEdits)
	return {project, renamed}
}

export function serializeProject(project) {
	return JSON.stringify({
		sprites: Object.fromEntries([...project.sprites].map(([name, sprite]) => [name, {content: sprite.content}])),
		nameEditList: project.nameEdits,
		colorEditMap: [...project.colorEdits],
		strokeEditMap: [...project.strokeEdits],
		variableMap: [...project.variables],
	})
}
