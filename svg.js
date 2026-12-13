const SVG_NS = 'http://www.w3.org/2000/svg'
const XLINK_NS = 'http://www.w3.org/1999/xlink'
const XML_NS = 'http://www.w3.org/XML/1998/namespace'

const elements = new Set(`
	svg g a switch defs symbol use view path rect circle ellipse line polyline polygon
	text tspan textPath title desc linearGradient radialGradient stop pattern clipPath mask marker
	filter feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting
	feDisplacementMap feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR
	feGaussianBlur feImage feMerge feMergeNode feMorphology feOffset fePointLight feSpecularLighting
	feSpotLight feTile feTurbulence image
`.trim().split(/\s+/))

const presentation = new Set(`
	alignment-baseline baseline-shift clip clip-path clip-rule color color-interpolation
	color-interpolation-filters color-rendering direction display dominant-baseline fill fill-opacity
	fill-rule filter flood-color flood-opacity font-family font-size font-size-adjust font-stretch
	font-style font-variant font-weight image-rendering isolation letter-spacing lighting-color
	marker marker-end marker-mid marker-start mask mix-blend-mode opacity overflow paint-order
	shape-rendering stop-color stop-opacity stroke stroke-dasharray stroke-dashoffset stroke-linecap
	stroke-linejoin stroke-miterlimit stroke-opacity stroke-width text-anchor text-decoration
	text-rendering transform transform-box transform-origin unicode-bidi vector-effect visibility
	white-space word-spacing writing-mode x y width height cx cy r rx ry
`.trim().split(/\s+/))

const attributes = new Set(`
	id class role aria-hidden aria-label aria-labelledby aria-describedby viewBox
	preserveAspectRatio version x1 y1 x2 y2 dx dy rotate d points pathLength textLength lengthAdjust
	startOffset method spacing side gradientUnits gradientTransform spreadMethod fx fy fr offset
	patternUnits patternContentUnits patternTransform clipPathUnits maskUnits maskContentUnits
	markerUnits markerWidth markerHeight refX refY orient filterUnits primitiveUnits in in2 result
	mode type values tableValues slope intercept amplitude exponent operator k1 k2 k3 k4 order
	kernelMatrix divisor bias targetX targetY edgeMode kernelUnitLength preserveAlpha surfaceScale
	diffuseConstant specularConstant specularExponent scale xChannelSelector yChannelSelector
	stdDeviation radius azimuth elevation limitingConeAngle z pointsAtX pointsAtY pointsAtZ
	baseFrequency numOctaves seed stitchTiles requiredFeatures requiredExtensions systemLanguage
`.trim().split(/\s+/))

const paints = new Set(['color', 'fill', 'stroke', 'stop-color', 'flood-color', 'lighting-color'])
const paintingElements = new Set(['path', 'rect', 'circle', 'ellipse', 'polyline', 'polygon', 'text', 'tspan', 'textPath', 'use'])
const sizingProperties = new Set(['x', 'y', 'width', 'height'])
const customPropertyName = /^--[a-zA-Z_][a-zA-Z0-9_-]*$/
const localUrl = /url\(\s*(?:"(#[^"\s]+)"|'(#[^'\s]+)'|(#[^"'\s()]+))\s*\)/gi
const resourceProperties = new Set(['fill', 'stroke', 'filter', 'clip-path', 'mask', 'marker', 'marker-end', 'marker-mid', 'marker-start'])
const permittedFunctions = new Set(`
	var calc min max clamp rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix light-dark
	matrix matrix3d translate translatex translatey translatez translate3d scale scalex scaley scalez
	scale3d rotate rotatex rotatey rotatez rotate3d skew skewx skewy perspective
	blur brightness contrast drop-shadow grayscale hue-rotate invert opacity saturate sepia
	inset circle ellipse polygon path rect xywh
`.trim().split(/\s+/))

function isSafeValue(value, permitLocalUrl = false) {
	if (typeof value !== 'string' || /[\\;{}<>\x00-\x08\x0b\x0c\x0e-\x1f]|\/\*/.test(value)) return false
	const remainder = permitLocalUrl ? value.replace(localUrl, '') : value
	return [...remainder.matchAll(/([\w-]+)\s*\(/g)].every(([, name]) => permittedFunctions.has(name.toLowerCase()))
}

export function validVariable(name, value) {
	return customPropertyName.test(name) && value.trim() !== '' && isSafeValue(value)
}

export function validReplacement(property, value) {
	return isSafeValue(value) && CSS.supports(property, value)
}

function* styleDeclarations(style) {
	for (const property of Array.from(style)) {
		const value = style.getPropertyValue(property)
		if (customPropertyName.test(property)) {
			if (!isSafeValue(value, true)) throw new Error('Unsupported CSS variable in SVG.')
		} else if (!presentation.has(property)) {
			continue
		} else if (!isSafeValue(value, resourceProperties.has(property))) {
			throw new Error('SVG styles may reference resources inside the same file only.')
		}
		yield {property, value, priority: style.getPropertyPriority(property)}
	}
}

function copyElement(source, svgDocument, stylesheets) {
	if (source.namespaceURI !== SVG_NS || !elements.has(source.localName)) {
		throw new Error('Unsupported SVG element <' + source.localName + '>. Export a static SVG.')
	}

	const target = svgDocument.createElementNS(SVG_NS, source.localName)
	for (const attribute of source.attributes) {
		const {localName, namespaceURI, value} = attribute
		if (namespaceURI === XML_NS && (localName === 'space' || localName === 'lang')) {
			target.setAttributeNS(XML_NS, 'xml:' + localName, value)
		} else if (localName === 'href' && (!namespaceURI || namespaceURI === XLINK_NS)) {
			if (source.localName === 'a') continue
			const embeddedImage = ['image', 'feImage'].includes(source.localName)
				&& /^data:image\/(?:png|jpeg|gif|webp);base64,[\w+/=]+$/i.test(value)
			if (!/^#[^#\s]+$/.test(value) && !embeddedImage) {
				throw new Error('SVG resources must be local references or embedded raster images.')
			}
			// SVG 2 href takes precedence over the legacy xlink attribute.
			if (!namespaceURI || !target.hasAttribute('href')) target.setAttribute('href', value)
		} else if (!namespaceURI && presentation.has(localName)) {
			if (!isSafeValue(value, resourceProperties.has(localName))) {
				throw new Error('SVG styles may reference resources inside the same file only.')
			}
			target.setAttribute(localName, value)
		} else if (!namespaceURI && attributes.has(localName)) {
			target.setAttribute(localName, value)
		}
	}
	for (const {property, value, priority} of styleDeclarations(source.style)) {
		target.style.setProperty(property, value, priority)
	}

	for (const child of source.childNodes) {
		if (child.nodeType === Node.ELEMENT_NODE && child.namespaceURI === SVG_NS) {
			if (child.localName === 'style') {
				const media = child.getAttribute('media')
				if (media && media !== 'all') throw new Error('SVG styles must apply independently of media queries.')
				stylesheets.push(child.textContent)
			} else if (child.localName !== 'metadata') {
				target.append(copyElement(child, svgDocument, stylesheets))
			}
		} else if (child.nodeType === Node.TEXT_NODE || child.nodeType === Node.CDATA_SECTION_NODE) {
			target.append(svgDocument.createTextNode(child.data))
		}
	}
	return target
}

function selectorSpecificity(selector) {
	const parts = selector.split(/[\s>+~]+/)
	if (parts.some(part => !/^(?:[a-z_][\w-]*|\*)?(?:[.#][\w-]+|:root)*$/i.test(part))) {
		throw new Error('Unsupported SVG stylesheet selector "' + selector + '". Inline its styles before importing.')
	}
	return [
		(selector.match(/#/g) || []).length,
		(selector.match(/\.|:root/g) || []).length,
		parts.filter(part => /^[a-z_]/i.test(part)).length,
	]
}

function compareSpecificity(first, second) {
	return first[0] - second[0] || first[1] - second[1] || first[2] - second[2]
}

function inlineStylesheets(root, stylesheets) {
	if (!stylesheets.length) return
	const stylesheet = new CSSStyleSheet()
	const rules = []
	for (const text of stylesheets) {
		// Constructed stylesheets stay detached. Only static, local style rules get inlined.
		if (/@import\b/i.test(text)) throw new Error('SVG styles cannot import external stylesheets.')
		stylesheet.replaceSync(text)
		for (const rule of stylesheet.cssRules) {
			if (!(rule instanceof CSSStyleRule) || rule.cssRules?.length) {
				throw new Error('Unsupported SVG stylesheet rule. Inline its styles before importing.')
			}
			const declarations = [...styleDeclarations(rule.style)]
			for (const selector of rule.selectorText.split(',').map(value => value.trim())) {
				rules.push({selector, specificity: selectorSpecificity(selector), declarations})
			}
		}
	}
	rules.sort((first, second) => compareSpecificity(first.specificity, second.specificity))
	for (const element of [root, ...root.querySelectorAll('*')]) {
		const matching = new Map()
		for (const rule of rules) {
			if (!element.matches(rule.selector)) continue
			for (const declaration of rule.declarations) {
				const previous = matching.get(declaration.property)
				if (!previous?.priority || declaration.priority) matching.set(declaration.property, declaration)
			}
		}
		for (const {property, value, priority} of matching.values()) {
			const inline = element.style.getPropertyValue(property)
			if (!inline || (priority && !element.style.getPropertyPriority(property))) {
				element.style.setProperty(property, value, priority)
			}
		}
	}
}

function dimension(value) {
	const match = value?.trim().match(/^([+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(px|in|cm|mm|q|pt|pc)?$/i)
	if (!match) return undefined
	const factor = {px: 1, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6, pt: 96 / 72, pc: 16}
	const result = Number(match[1]) * factor[match[2]?.toLowerCase() || 'px']
	return Number.isFinite(result) && result > 0 ? result : undefined
}

function prepareViewBox(root) {
	if (root.hasAttribute('viewBox')) {
		const values = root.getAttribute('viewBox').trim().split(/[\s,]+/)
		if (values.length !== 4 || values.some(value => !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(Number(value)))
			|| Number(values[2]) <= 0 || Number(values[3]) <= 0) {
			throw new Error('SVG viewBox must contain four numbers and positive dimensions.')
		}
		return
	}
	const width = dimension(root.style.width || root.getAttribute('width'))
	const height = dimension(root.style.height || root.getAttribute('height'))
	if (width || height) root.setAttribute('viewBox', '0 0 ' + (width || 300) + ' ' + (height || 150))
}

function* properties(root) {
	for (const element of [root, ...root.querySelectorAll('*')]) {
		for (const property of [...paints, 'stroke-width']) {
			const inline = element.style.getPropertyValue(property)
			const value = inline || element.getAttribute(property)
			if (value !== null) yield {element, property, value, inline}
		}
	}
}

export function parseSprite(content) {
	// The bundled project has public SVG doctypes. Internal entity declarations are unnecessary.
	if (/<!ENTITY\s/i.test(content)) throw new Error('SVG entity declarations are unsupported.')
	const parsed = new DOMParser().parseFromString(content, 'image/svg+xml')
	const source = parsed.documentElement
	if (source.namespaceURI !== SVG_NS || source.localName !== 'svg' || parsed.querySelector('parsererror')) {
		throw new Error('Expected a well-formed SVG file.')
	}

	const svgDocument = document.implementation.createDocument(SVG_NS, '', null)
	const stylesheets = []
	const root = copyElement(source, svgDocument, stylesheets)
	if (source.hasAttribute('xmlns:serif')) {
		// Affinity can export the artboard as an otherwise visible rectangle.
		const artboard = root.querySelector(':scope > rect[id]')
		if (artboard && /^artboard(?:\b|\d|[_-])/i.test(artboard.id)) artboard.remove()
	}
	svgDocument.append(root)
	inlineStylesheets(root, stylesheets)
	prepareViewBox(root)
	const ids = new Set()
	for (const element of [root, ...root.querySelectorAll('[id]')]) {
		if (!element.hasAttribute('id')) continue
		const id = element.getAttribute('id')
		if (!id || ids.has(id)) throw new Error('SVG contains an empty or duplicate internal ID.')
		ids.add(id)
	}

	// Keep the default paint editable where the artwork relies on it. Preserve explicit inheritance.
	if (!root.hasAttribute('fill') && !root.style.fill && [...root.querySelectorAll('*')].some(element =>
		paintingElements.has(element.localName) && !element.closest('[fill]') && !inheritedInlineFill(element))) {
		root.setAttribute('fill', 'black')
	}

	const colors = new Set()
	const strokes = new Set()
	for (const {property, value} of properties(root)) {
		if (!value || /url\(/i.test(value)) continue
		if (property === 'stroke-width') strokes.add(value)
		else colors.add(value)
	}
	return {content, root, colors, strokes}
}

function inheritedInlineFill(element) {
	for (let current = element; current; current = current.parentElement) {
		if (current.style.fill) return true
	}
	return false
}

function resolveFragment(id, resolve) {
	try {
		return resolve(decodeURIComponent(id))
	} catch {
		return resolve(id)
	}
}

function rewriteUrl(value, resolve) {
	return value.replace(localUrl, (_, quoted, apostrophe, unquoted) => {
		const id = (quoted || apostrophe || unquoted).slice(1)
		return 'url(#' + resolveFragment(id, resolve) + ')'
	})
}

function rewriteReferences(element, resolve) {
	for (const attribute of [...element.attributes]) {
		const {name, value} = attribute
		if (name === 'href' && value.startsWith('#')) {
			element.setAttribute(name, '#' + resolveFragment(value.slice(1), resolve))
		} else if (name === 'aria-labelledby' || name === 'aria-describedby') {
			element.setAttribute(name, value.trim().split(/\s+/).map(resolve).join(' '))
		} else if (resourceProperties.has(name)) {
			element.setAttribute(name, rewriteUrl(value, resolve))
		}
	}
	for (const property of Array.from(element.style)) {
		if (resourceProperties.has(property) || customPropertyName.test(property)) {
			const value = rewriteUrl(element.style.getPropertyValue(property), resolve)
			element.style.setProperty(property, value, element.style.getPropertyPriority(property))
		}
	}
}

export function buildSpritesheet(sprites, names, colorEdits, strokeEdits) {
	const svgDocument = document.implementation.createDocument(SVG_NS, 'svg', null)
	const defs = svgDocument.createElementNS(SVG_NS, 'defs')
	svgDocument.documentElement.append(defs)
	const reservedIds = new Set(names.values())
	let nextId = 0

	for (const [name, outputName] of names) {
		const root = svgDocument.importNode(sprites.get(name).root, true)
		for (const {element, property, value, inline} of properties(root)) {
			const replacement = (property === 'stroke-width' ? strokeEdits : colorEdits).get(value)
			if (!replacement) continue
			if (inline) element.style.setProperty(property, replacement, element.style.getPropertyPriority(property))
			else element.setAttribute(property, replacement)
		}

		const ids = new Map()
		function resolve(id) {
			if (!ids.has(id)) {
				let next
				do {
					next = 'sprite-ref-' + ++nextId
				} while (reservedIds.has(next))
				ids.set(id, next)
			}
			return ids.get(id)
		}
		if (root.hasAttribute('id')) ids.set(root.getAttribute('id'), outputName)
		for (const element of root.querySelectorAll('[id]')) {
			element.id = resolve(element.getAttribute('id'))
		}
		for (const element of [root, ...root.querySelectorAll('*')]) rewriteReferences(element, resolve)

		const symbol = svgDocument.createElementNS(SVG_NS, 'symbol')
		symbol.id = outputName
		for (const attribute of root.attributes) {
			if (attribute.name === 'id' || sizingProperties.has(attribute.name)) continue
			symbol.setAttributeNS(attribute.namespaceURI, attribute.name, attribute.value)
		}
		for (const property of sizingProperties) symbol.style.removeProperty(property)
		if (!symbol.style.length) symbol.removeAttribute('style')
		while (root.firstChild) symbol.append(root.firstChild)
		defs.append(symbol)
	}
	return new XMLSerializer().serializeToString(svgDocument)
}
