const precinct = document.querySelector('#precinct')
const contextButton = document.querySelector('#switch-map')
const courtyard = document.querySelector('#courtyard-view')
const context = document.querySelector('#neighbourhood-view')
const spaceDetails = document.querySelector('#space-details')
const neighbourhoodDetails = document.querySelector('#neighbourhood-details')
const map = document.querySelector('#neighbourhood-map')

function connectHotspots(controls, details) {
  const buttons = [...controls.querySelectorAll('button')]
  const descriptions = [...details.children]

  function select(value) {
    buttons.forEach((button) => button.setAttribute('aria-pressed', button.value === value))
    descriptions.forEach((description) => { description.hidden = description.dataset.place !== value })
  }

  select(buttons[0].value)
  controls.hidden = false
  controls.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (button) select(button.value)
  })
}

connectHotspots(document.querySelector('#space-controls'), spaceDetails)
connectHotspots(document.querySelector('#neighbourhood-controls'), neighbourhoodDetails)

contextButton.hidden = false
contextButton.addEventListener('click', () => {
  const showingContext = precinct.toggleAttribute('data-context')
  contextButton.setAttribute('aria-expanded', showingContext)
  contextButton.firstChild.nodeValue = showingContext ? 'Back to the courtyard ' : 'See it in context '
  courtyard.inert = showingContext
  context.inert = !showingContext
  spaceDetails.hidden = showingContext
  neighbourhoodDetails.hidden = !showingContext
  if (showingContext) drawMap()
})

function drawMap() {
  const ctx = map.getContext('2d')
  if (!ctx) return
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  map.width = Math.round(map.clientWidth * ratio)
  map.height = Math.round(map.clientHeight * ratio)
  ctx.setTransform(map.width / 1000, 0, 0, map.height / 500, 0, 0)

  function fill(path, colour) {
    ctx.fillStyle = colour
    ctx.fill(new Path2D(path))
  }

  function line(path, colour, width) {
    ctx.strokeStyle = colour
    ctx.lineWidth = width
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.stroke(new Path2D(path))
  }

  ctx.fillStyle = '#e6e5d9'
  ctx.fillRect(0, 0, 1000, 500)

  fill('M0 0 H315 Q282 68 308 125 T328 238 T373 357 Q410 419 405 500 H0 Z', '#bdd0c7')
  fill('M315 0 Q282 68 308 125 T328 238 T373 357 Q410 419 405 500 H445 Q446 423 413 353 Q363 278 365 222 T344 117 Q331 63 358 0 Z', '#cad3b8')
  fill('M819 24 L990 14 L1000 141 L850 154 L806 118 Z M486 380 L620 364 L644 467 L530 500 L460 450 Z M926 338 L1000 328 V480 L910 470 Z', '#cbd6bd')

  const roads = [
    'M359 0 Q330 64 344 117 T362 223 Q362 284 413 355 T445 500',
    'M349 139 L491 147 L630 134 L766 148 L1000 125',
    'M371 225 L553 234 L670 220 L769 227 L1000 206',
    'M397 320 L516 329 L643 321 L778 313 L1000 298',
    'M432 415 L561 417 L697 403 L790 387 L1000 365',
    'M510 0 L491 147 L508 238 L516 329 L561 417 L590 500',
    'M655 0 L630 134 L659 221 L643 321 L697 403 L704 500',
    'M786 0 L766 148 L769 227 L778 313 L790 387 L820 500',
    'M914 0 L903 150 L902 213 L914 303 L905 374 L926 500',
  ]
  roads.forEach((road) => line(road, '#c7c6b9', 8))
  roads.forEach((road) => line(road, '#faf8ef', 6))
  line('M366 246 L548 242 L670 230 L778 237 L1000 216', '#f8f1da', 10)
  ctx.setLineDash([4, 8])
  line('M781 -8 L753 145 L757 226 L766 307', '#748c73', 3)
  ctx.setLineDash([])
  line('M328 20 Q306 73 324 125 T344 223 Q333 273 382 354 Q416 415 423 486', '#8f9f7e', 2.2)
}

new ResizeObserver(() => {
  if (precinct.hasAttribute('data-context')) drawMap()
}).observe(map)
