var COLOR_STYLE_ATTRIBUTES = new Set([
	'color',
	'fill',
	'stop-color',
	'stroke',
])
var STYLES_TO_MAKE_OVERRIDABLE = [
	...COLOR_STYLE_ATTRIBUTES,
	'stroke-width',
	'fill-opacity',
	'fill-rule',
	'stroke-linecap',
	'stroke-linejoin',
	'stroke-miterlimit',
	'stroke-opacity',
]
var DEFAULT_ATTRIBUTE_VALUE_BY_ELEMENT = {
	fill: {
		animate: 'remove',
		animateMotion: 'remove',
		animateTransform: 'remove',
		circle: 'black',
		ellipse: 'black',
		path: 'black',
		polygon: 'black',
		polyline: 'black',
		rect: 'black',
		set: 'remove',
		text: 'black',
		textPath: 'black',
		tref: 'black',
		tspan: 'black',
	},
}

// State

var bus = new EventTarget()
var sprites = new Map()
var nameEditList = []
var colorEditMap = new Map()
var strokeEditMap = new Map()
var variableMap = new Map()

// Init

loadLabelState()
setTimeout(function () {
	deserializeSpritesheet(localStorage.lastProject)
	bus.dispatchEvent(new Event('project:init'))
})

// Event bindings

document.body.addEventListener('click', triggerToolbarAction)
bus.addEventListener('action:add-sprites', openAddSpriteWindow)
bus.addEventListener('action:select-all', selectAllSprites)
bus.addEventListener('action:deselect-all', deselectAllSprites)
bus.addEventListener('action:save-project', saveProject)
bus.addEventListener('action:open-project', openOpenProjectWindow)
bus.addEventListener('action:new-project', startNewProject)
bus.addEventListener('action:toggle-labels', toggleLabels)
bus.addEventListener('action:delete-selection', deleteSelection)
bus.addEventListener('sprites:add', drawSpritesheet)
bus.addEventListener('sprites:delete', drawSpritesheet)
bus.addEventListener('sprites:add', toggleMenuButtons)
bus.addEventListener('sprites:delete', toggleMenuButtons)
bus.addEventListener('project:init', drawSpritesheet)
bus.addEventListener('project:init', toggleMenuButtons)
bus.addEventListener('project:init', updateCustomStyles)
bus.addEventListener('project:load', toggleMenuButtons)
bus.addEventListener('project:load', drawSpritesheet)
bus.addEventListener('name-edit:apply', drawSpritesheet)
bus.addEventListener('color-edit:apply', drawSpritesheet)
bus.addEventListener('stroke-edit:apply', drawSpritesheet)
bus.addEventListener('variable-edit:apply', updateCustomStyles)
bus.addEventListener('sprites:add', saveSpritesheet)
bus.addEventListener('sprites:delete', saveSpritesheet)
bus.addEventListener('project:load', saveSpritesheet)
bus.addEventListener('name-edit:apply', saveSpritesheet)
bus.addEventListener('color-edit:apply', saveSpritesheet)
bus.addEventListener('stroke-edit:apply', saveSpritesheet)
bus.addEventListener('variable-edit:apply', saveSpritesheet)

// Custom elements

customElements.define('x-name-edit', class extends HTMLElement {
	connectedCallback() {
		var this_ = this
		var $select = this.querySelector('select')
		var $firstParam = this.querySelector('label:nth-of-type(2)')
		var $secondParam = this.querySelector('label:last-of-type')
		var $removeButton = this.querySelector('button')

		configureEditInputs()

		this.querySelector('select').addEventListener('change', configureEditInputs)
		$removeButton.addEventListener('click', removeSelf)

		function configureEditInputs() {
			switch ($select.value) {
				case 'sp':
					$firstParam.firstElementChild.textContent = 'Prefix'
					$secondParam.hidden = true
					break
				case 'ss':
					$firstParam.firstElementChild.textContent = 'Suffix'
					$secondParam.hidden = true
					break
				case 'ap':
					$firstParam.firstElementChild.textContent = 'Prefix'
					$secondParam.hidden = true
					break
				case 'as':
					$firstParam.firstElementChild.textContent = 'Suffix'
					$secondParam.hidden = true
					break
				case 'rp':
					$firstParam.firstElementChild.textContent = 'Search for'
					$secondParam.firstElementChild.textContent = 'Replace with'
					$secondParam.hidden = false
					break
			}
		}

		function removeSelf() {
			this_.remove()
		}
	}
})

customElements.define('x-name-editor', class extends HTMLElement {
	connectedCallback() {
		var $dialog = this.querySelector('dialog')
		var $form = this.querySelector('form')
		var $nameEditList = this.querySelector('.edit-list')
		var $nameTest = this.querySelector('.name-test')
		var $testResult = this.querySelector('.test-result')
		var $nameTemplate = $nameEditList.firstElementChild.cloneNode(true)
		var $addEdit = this.querySelector('.add-edit')
		var $close = this.querySelector('.close')

		bus.addEventListener('action:name-editor', openDialog)
		bus.addEventListener('project:init', updateFormFields)
		bus.addEventListener('project:load', updateFormFields)
		this.addEventListener('input', applyEditToTest)
		this.addEventListener('change', applyEditToTest)
		$form.addEventListener('submit', applyNameEdits)
		$addEdit.addEventListener('click', addEditToEditList)
		$close.addEventListener('click', closeDialog)

		function openDialog() {
			$dialog.showModal()
		}

		function closeDialog() {
			$dialog.close()
		}

		function updateFormFields() {
			var nameEdits = [...nameEditList]

			for (var i = 0; i < nameEdits.length; i++) {
				var [action, param1, param2] = nameEdits[i]
				var $name = $nameEditList.children[i]
				if (!$name) {
					$name = $nameTemplate.cloneNode(true)
					$nameEditList.append($name)
				}
				$name.querySelector('[name=action]').value = action
				$name.querySelector('[name=param1]').value = param1
				$name.querySelector('[name=param2]').value = param2
			}

			for (; i < $nameEditList.length; i++)
				$nameEditList.lastElementChild.remove()
		}

		function applyNameEdits(ev) {
			ev.preventDefault()
			nameEditList = createEditList()
			$dialog.close()
			bus.dispatchEvent(new Event('name-edit:apply'))
		}

		function addEditToEditList() {
			var edit = $nameTemplate.cloneNode(true)
			$nameEditList.append(edit)
		}

		function applyEditToTest(ev) {
			var editList = createEditList()
			var testText = $nameTest.value
			for (var [action, ...params] of editList) testText = editFunctions[action](...params)(testText)
			$testResult.value = testText
		}

		function createEditList() {
			var formData = new FormData($form)

			var actionList = formData.getAll('action')
			var paramList1 = formData.getAll('param1')
			var paramList2 = formData.getAll('param2')
			var editList = []

			for (var i = 0; i < actionList.length; i++) {
				var action = actionList[i]
				var param1 = paramList1[i]
				var param2 = paramList2[i]
				if (!param1) continue
				editList.push([action, param1, param2])
			}

			return editList
		}
	}
})

customElements.define('x-color-editor', class extends HTMLElement {
	connectedCallback() {
		var $dialog = this.querySelector('dialog')
		var $form = this.querySelector('form')
		var $colorEditList = this.querySelector('.color-edit-list')
		var $closeButton = this.querySelector('.close')

		bus.addEventListener('action:color-editor', openDialog)
		bus.addEventListener('sprites:add', updateFormFields)
		bus.addEventListener('sprites:delete', updateFormFields)
		bus.addEventListener('project:init', updateFormFields)
		bus.addEventListener('project:load', updateFormFields)
		$form.addEventListener('submit', applyEdits)
		$closeButton.addEventListener('click', closeDialog)

		function openDialog() {
			$dialog.showModal()
		}

		function closeDialog() {
			$dialog.close()
		}

		function applyEdits(ev) {
			ev.preventDefault()
			colorEditMap = collectEditsFromEditList($form)
			$dialog.close()
			bus.dispatchEvent(new Event('color-edit:apply'))
		}

		function updateFormFields() {
			populateEditList($colorEditList, 'colors', colorEditMap)
		}
	}
})

customElements.define('x-stroke-editor', class extends HTMLElement {
	connectedCallback() {
		var $dialog = this.querySelector('dialog')
		var $form = this.querySelector('form')
		var $strokeEditList = this.querySelector('.stroke-edit-list')
		var $closeButton = this.querySelector('.close')

		bus.addEventListener('action:stroke-editor', openDialog)
		bus.addEventListener('sprites:add', updateFormFields)
		bus.addEventListener('sprites:delete', updateFormFields)
		bus.addEventListener('project:init', updateFormFields)
		bus.addEventListener('project:load', updateFormFields)
		$form.addEventListener('submit', applyEdits)
		$closeButton.addEventListener('click', closeDialog)

		function openDialog() {
			$dialog.showModal()
		}

		function closeDialog() {
			$dialog.close()
		}

		function applyEdits(ev) {
			ev.preventDefault()
			strokeEditMap = collectEditsFromEditList($form)
			$dialog.close()
			bus.dispatchEvent(new Event('stroke-edit:apply'))
		}

		function updateFormFields() {
			populateEditList($strokeEditList, 'strokes', strokeEditMap)
		}
	}
})

customElements.define('x-variable-editor', class extends HTMLElement {
	connectedCallback() {
		var $form = this.querySelector('form')
		var $closeButton = this.querySelector('.close')
		var $addVariableButton = this.querySelector('.add-variable')
		var $dialog = this.querySelector('dialog')
		var $variableList = this.querySelector('.variable-list')
		var $variableTemplate = $variableList.firstElementChild.cloneNode(true)

		bus.addEventListener('action:variable-editor', openDialog)
		bus.addEventListener('project:init', updateFormFields)
		bus.addEventListener('project:load', updateFormFields)
		$form.addEventListener('submit', applyVariables)
		$form.addEventListener('click', removeVariable)
		$closeButton.addEventListener('click', closeDialog)
		$addVariableButton.addEventListener('click', addVariable)

		function openDialog() {
			$dialog.showModal()
		}

		function closeDialog() {
			$dialog.close()
		}

		function updateFormFields() {
			var variables = [...variableMap]

			for (var i = 0; i < variables.length; i++) {
				var [name, value] = variables[i]
				var $variable = $variableList.children[0]
				if (!$variable) {
					$variable = $variableTemplate.cloneNode(true)
					$variableList.append($variable)
				}
				$variable.querySelector('[name=name]').value = name
				$variable.querySelector('[name=value]').value = value
			}

			for (; i < $variableList.length; i++)
				$variableList.lastElementChild.remove()
		}

		function applyVariables(ev) {
			ev.preventDefault()
			var formData = new FormData($form)
			var names = formData.getAll('name')
			var values = formData.getAll('value')

			variableMap = new Map()
			for (var i = 0; i < names.length; i++) {
				var name = names[i]
				var value = values[i]
				if (!name || !value) continue
				variableMap.set(name, value)
			}

			closeDialog()
			bus.dispatchEvent(new Event('variable-edit:apply'))
		}

		function addVariable() {
			var $variable = $variableTemplate.cloneNode(true)
			$variable.querySelector('[name=name]').value = ''
			$variable.querySelector('[name=value]').value = ''
			$variableList.append($variable)
		}

		function removeVariable(ev) {
			ev.target.closest('button')?.closest('fieldset')?.remove()
		}
	}
})

// Event handlers

function triggerToolbarAction(ev) {
	var $button = ev.target.closest('button[data-action]')
	if (!$button) return
	bus.dispatchEvent(new Event('action:' + $button.dataset.action))
}

function selectAllSprites() {
	for (var $checkbox of document.querySelectorAll('input[name="sprite-name"]:not(:checked)'))
		$checkbox.checked = true
}

function deselectAllSprites() {
	for (var $checkbox of document.querySelectorAll('input[name="sprite-name"]:checked'))
		$checkbox.checked = false
}

function deleteSelection(ev) {
	var selectedSpriteNames = new FormData(document.getElementById('selection')).getAll('sprite-name')
	for (var spriteName of selectedSpriteNames) sprites.delete(spriteName)
	console.assert(sprites.size == 0, 'Deleted all sprites')
	bus.dispatchEvent(new Event('sprites:delete'))
}

function openAddSpriteWindow() {
	var $tempInput = document.createElement('input')
	$tempInput.type = 'file'
	$tempInput.accept = 'image/svg+xml'
	$tempInput.multiple = true
	$tempInput.addEventListener('change', addSpriteFiles)
	$tempInput.click()
}

function addSpriteFiles(ev) {
	var fileList = ev.target.files
	var spritesLoaded = []
	for (let file of fileList) {
		let reader = new FileReader()
		reader.addEventListener('load', function () {
			var sprite = createSprite(file.name.replace(/\.svg$/, ''), reader.result)

			spritesLoaded.push(sprite)
			if (spritesLoaded.length == fileList.length) {
				for (var sprite of spritesLoaded) sprites.set(sprite.name, sprite)
				console.assert(sprites.size >= spritesLoaded.length, 'Added sprites')
				bus.dispatchEvent(new Event('sprites:add'))
			}
		})
		reader.readAsText(file)
	}
}

function startNewProject() {
	sprites = new Map()
	nameEditList = []
	colorEditMap = new Map()
	strokeEditMap = new Map()
	bus.dispatchEvent(new Event('sprites:delete'))
}

function toggleLabels(toggle) {
	var $sidebar = document.getElementById('sidebar')
	$sidebar.toggleAttribute('data-nolabel')
	localStorage.nolabel = $sidebar.hasAttribute('data-nolabel')
}

function loadLabelState() {
	document.getElementById('sidebar').toggleAttribute('data-nolabel', localStorage.nolabel == 'true')
}

function drawSpritesheet() {
	var $intro = document.getElementById('intro')
	var $spriteList = document.getElementById('sprite-list')
	var $downloadLink = document.getElementById('download-spritesheet')

	$spriteList.hidden = !sprites.size
	$intro.hidden = sprites.size

	if (!sprites.size) {
		// Performance optimization when clearing sprites
		$spriteList.replaceChildren()
		$downloadLink.removeAttribute('href')
		return
	}

	// Create a new blank SVG document
	var $spritesheetDocument = new DOMParser().parseFromString(
		`<?xml version="1.0" encoding="utf-8"?><svg xmlns="http://www.w3.org/2000/svg"><defs></defs></svg>`,
		'image/svg+xml',
	)
	var $spritesheetDefs = $spritesheetDocument.querySelector('defs')

	// Apply name edit
	var nameEditFunctionList = []
	for (var [action, param1, param2] of nameEditList)
		nameEditFunctionList.push(editFunctions[action](param1, param2))

	var spriteNameList = []

	// Parse and process all sprites
	for (var [name, sprite] of sprites) {
		var editedName = name
		for (var edit of nameEditFunctionList) editedName = edit(editedName)
		spriteNameList.push({editedName, name})

		applyEditsToSprite(sprite, 'colors', colorEditMap)
		applyEditsToSprite(sprite, 'strokes', strokeEditMap)

		var $spriteDocument = sprite.document

		// Copy the contents of the defs to the spritesheet defs
		for (var $defs of $spriteDocument.querySelectorAll('defs'))
			for (var $defChild of $defs.childNodes)
				$spritesheetDefs.append($defChild.cloneNode(true))

		// Copy the actual graphics into a symbol
		var $spriteSymbol = $spritesheetDocument.createElementNS('http://www.w3.org/2000/svg', 'symbol')
		$spriteSymbol.id = editedName
		for (var $graphicNode of $spriteDocument.querySelectorAll('svg > :not(defs)'))
			$spriteSymbol.append($graphicNode.cloneNode(true))
		$spriteSymbol.setAttribute('viewBox', $spriteDocument.querySelector('svg').getAttribute('viewBox'))
		$spriteSymbol.setAttribute('style', $spriteDocument.querySelector('svg').getAttribute('style'))

		// Append the sprite to the spritesheet
		$spritesheetDefs.append($spriteSymbol)
	}

	spriteNameList.sort()

	// Draw the spritesheet in the list
	var spritesheetURL = URL.createObjectURL(new Blob([$spritesheetDocument.documentElement.outerHTML], {type: 'image/svg+xml'}))
	for (var i = 0; i < spriteNameList.length; i++) {
		var {editedName, name} = spriteNameList[i]
		var $listItem = $spriteList.children[i]
		if (!$listItem) {
			$listItem = document.createElement('li')
			// language=HTML
			$listItem.innerHTML = `
				<label>
					<span class="checkmark">
						<input type="checkbox" name="sprite-name" form="selection">
						<svg aria-hidden="true"><use href="graphics.svg#checkmark"/></svg>
					</span>
					<span class="icon">
						<svg>
							<use/>
						</svg>
					</span>
					<span class="label"></span>
				</label>
			`
			$spriteList.append($listItem)
		}
		$listItem.querySelector('input').value = name
		$listItem.querySelector('.icon use').setAttribute('href', spritesheetURL + '#' + editedName)
		$listItem.querySelector('.label').textContent = editedName
	}

	// Clean up the remaining items if any
	for (; i < $spriteList.children.length; i++)
		$spriteList.children[i].hidden = true

	// Set the download URL of the download link
	$downloadLink.href = spritesheetURL
	$downloadLink.download = 'spritesheet.svg'
}

function updateCustomStyles() {
	var $customStyles = document.getElementById('custom-styles')
	var stylesheet = '#sprite-list .icon svg {'
	for (var [name, value] of variableMap)
		stylesheet += `${name}: ${value};`
	stylesheet += '}'
	$customStyles.textContent = stylesheet;
}

function toggleMenuButtons() {
	var noSprites = !sprites.size
	document.querySelector('button[data-action=new-project]').disabled = noSprites
	document.querySelector('button[data-action=save-project]').disabled = noSprites
	document.querySelector('button[data-action=select-all]').disabled = noSprites
	document.querySelector('button[data-action=deselect-all]').disabled = noSprites
	document.querySelector('button[data-action=delete-selection]').disabled = noSprites
	document.querySelector('button[data-action=name-editor]').disabled = noSprites
	document.querySelector('button[data-action=color-editor]').disabled = noSprites
	document.querySelector('button[data-action=stroke-editor]').disabled = noSprites
	document.querySelector('button[data-action=variable-editor]').disabled = noSprites
}

function saveProject() {
	var projectData = serializeSpritesheet()
	var url = URL.createObjectURL(new Blob([JSON.stringify(projectData)], {type: 'application/json'}))
	var $temporaryLink = document.createElement('a')
	$temporaryLink.href = url
	$temporaryLink.download = 'svgspirit-project.json'
	$temporaryLink.click()
}

function openOpenProjectWindow() {
	var $tempInput = document.createElement('input')
	$tempInput.type = 'file'
	$tempInput.accept = 'application/json'
	$tempInput.multiple = true
	$tempInput.addEventListener('change', loadProject)
	$tempInput.click()
}

function loadProject(ev) {
	var file = ev.target.files[0]
	var reader = new FileReader()
	reader.addEventListener('load', function () {
		try {
			deserializeSpritesheet(reader.result)
		}
		catch (e) {
			alert('The file is corrupt or otherwise malformed. Please use a different file.')
			return
		}
		bus.dispatchEvent(new Event('project:load'))
	})
	reader.readAsText(file)
}

// Sprite data

function saveSpritesheet() {
	var projectData = serializeSpritesheet()
	localStorage.lastProject = JSON.stringify(projectData)
}

function serializeSpritesheet() {
	var projectData = {
		sprites: {},
		nameEditList: [...nameEditList],
		colorEditMap: [...colorEditMap],
		variableMap: [...variableMap],
	}

	for (var [name, sprite] of sprites)
		projectData.sprites[name] = {content: sprite.content}

	return projectData
}

function deserializeSpritesheet(json) {
	if (!json) return
	var data = JSON.parse(json)
	nameEditList = data.nameEditList
	colorEditMap = new Map(data.colorEditMap)
	variableMap = new Map(data.variableMap)
	sprites = new Map()
	for (var name in data.sprites) {
		var {content} = data.sprites[name]
		sprites.set(name, createSprite(name, content))
	}
}

function createSprite(name, content) {
	var sprite = {
		name,
		content,
		document: new DOMParser().parseFromString(content, 'image/svg+xml'),
		markedForExport: true,
		colors: new MultiMap(),
		strokes: new MultiMap(),
	}

	// Pre-process the SVG nodes and index colors
	var walker = sprite.document.createTreeWalker(sprite.document.documentElement, NodeFilter.SHOW_ELEMENT)
	var currentNode
	while (currentNode = walker.nextNode()) {
		for (var attributeName of STYLES_TO_MAKE_OVERRIDABLE) {
			if (currentNode.style.getPropertyValue(attributeName)) {
				// Convert style properties to attributes because they have lower priority,
				// and thus makes them easier to override in the application stylesheet.
				currentNode.setAttribute(attributeName, currentNode.style.getPropertyValue(attributeName))
				currentNode.style.removeProperty(attributeName)
			}
			if (!currentNode.hasAttribute(attributeName)) {
				var defaultValue = DEFAULT_ATTRIBUTE_VALUE_BY_ELEMENT[attributeName]?.[currentNode.tagName.toLowerCase()]
				if (defaultValue) currentNode.setAttribute(attributeName, defaultValue)
			}
			if (currentNode.hasAttribute(attributeName)) {
				if (COLOR_STYLE_ATTRIBUTES.has(attributeName))
					var attributeCategory = sprite.colors
				else if (attributeName == 'stroke-width')
					var attributeCategory = sprite.strokes
				else continue

				var attributeNode = currentNode.getAttributeNode(attributeName)
				var value = attributeNode.value
				attributeCategory.append(value, attributeNode)
				attributeNode.originalValue = value
			}
		}
	}

	return sprite
}

// Editor functions

var editFunctions = {
	sp: createPrefixRemover,
	ss: createSuffixRemover,
	ap: createPrefixAdder,
	as: createSuffixAdder,
	rp: createReplacer,
}

function createPrefixRemover(prefix) {
	var prefixRe = new RegExp('^' + escapeRegExp(prefix))
	return function (text) {
		return text.replace(prefixRe, '')
	}
}

function createSuffixRemover(suffix) {
	var suffixRe = new RegExp(escapeRegExp(suffix) + '$')
	return function (text) {
		return text.replace(suffixRe, '')
	}
}

function createPrefixAdder(prefix) {
	return function (text) {
		return prefix + text
	}
}

function createSuffixAdder(suffix) {
	return function (text) {
		return text + suffix
	}
}

function createReplacer(searchFor, replaceWith) {
	var searchRe = new RegExp(escapeRegExp(searchFor), 'g')
	return function (text) {
		return text.replace(searchRe, replaceWith)
	}
}

function populateEditList($list, attributeKey, attributeEditMap) {
	var attributeMap = new MultiMap()
	for (var sprite of sprites.values())
		attributeMap.merge(sprite[attributeKey])
	var attributeValues = [...attributeMap.keys()]

	// Pre-populate form fields
	for (var i = 0; i < attributeValues.length; i++) {
		var $item = $list.children[i]
		var originalValue = attributeValues[i]
		var replacementValue = attributeEditMap.get(originalValue) || ''
		if (!$item) {
			$item = $list.children[0].cloneNode(true)
			$list.append($item)
		}
		$item.querySelector('[name=original]').value = originalValue
		$item.querySelector('[name=replacement]').value = replacementValue
	}

	// Clean up surplus fields
	for (; i < $list.length; i++)
		$list.lastElementChild.remove()
}

function collectEditsFromEditList($form) {
	var formData = new FormData($form)
	var originalList = formData.getAll('original')
	var replacementList = formData.getAll('replacement')
	var editMap = new Map()

	for (var i = 0; i < originalList.length; i++) {
		var original = originalList[i]
		var replacement = replacementList[i]
		if (replacement) editMap.set(original, replacement)
	}

	return editMap
}

function applyEditsToSprite(sprite, attributeKey, attributeEditMap) {
	for (var [originalValue, replacementValue] of attributeEditMap) {
		var attributeNodeList = sprite[attributeKey].get(originalValue)
		for (var attributeNode of attributeNodeList)
			attributeNode.value = replacementValue
	}
}

// Misc

function escapeRegExp(text) {
	return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&')
}

class MultiMap {
	#map

	constructor() {
		this.#map = new Map()
	}

	get(key) {
		return this.#map.get(key) || []
	}

	set(key, value) {
		this.#map.set(key, value)
	}

	append(key, ...values) {
		var existingValues = this.get(key)
		existingValues.push(...values)
		this.set(key, existingValues)
	}

	has(key) {
		return this.#map.has(key)
	}

	keys() {
		return this.#map.keys()
	}

	entries() {
		return this.#map.entries()
	}

	merge(other) {
		for (var [key, values] of other.entries())
			this.append(key, ...values)
	}

	[Symbol.iterator]() {
		return this.#map[Symbol.iterator]()
	}
}
