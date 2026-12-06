import './neighbourhood.js'

const navigation = document.querySelector('#navigation')
const hero = document.querySelector('#experience')
const menu = document.querySelector('#menu-toggle')
const navMenu = document.querySelector('#nav-menu')
const sectionLinks = [...navMenu.querySelectorAll('a[href^="#"]')].map((link) => ({
  link,
  section: document.querySelector(link.getAttribute('href')),
}))
const scenes = [...document.querySelectorAll('[data-cinematic]')]
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const gallery = document.querySelector('#residence-gallery')
const residences = [...gallery.children]
const previous = document.querySelector('#gallery-prev')
const next = document.querySelector('#gallery-next')
const galleryPosition = document.querySelector('#gallery-position')
let scheduledFrame = 0
let currentSection = null
let currentResidence = 0
let headerVisible

function setMenu(open) {
  menu.setAttribute('aria-expanded', open)
}

function menuIsOpen() {
  return menu.getAttribute('aria-expanded') === 'true'
}

menu.hidden = false
menu.addEventListener('click', () => setMenu(!menuIsOpen()))
navigation.addEventListener('click', (event) => {
  if (event.target.closest('a')) setMenu(false)
})
document.addEventListener('click', (event) => {
  if (menuIsOpen() && !navigation.contains(event.target)) setMenu(false)
})
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !menuIsOpen()) return
  setMenu(false)
  menu.focus({ preventScroll: true })
})
matchMedia('(max-width: 1050px)').addEventListener('change', () => setMenu(false))

document.querySelector('#gallery-controls').hidden = false

function showResidence(direction) {
  residences[currentResidence + direction]?.scrollIntoView({ block: 'start' })
}

previous.addEventListener('click', () => showResidence(-1))
next.addEventListener('click', () => showResidence(1))

function updateHeader(visible) {
  if (visible === headerVisible) return
  headerVisible = visible
  navigation.toggleAttribute('data-visible', visible)
  navigation.inert = !visible
  if (!visible) setMenu(false)
}

function updateCurrentSection(section) {
  if (section === currentSection) return
  currentSection?.link.removeAttribute('aria-current')
  currentSection = section
  currentSection?.link.setAttribute('aria-current', 'location')
}

function updateCurrentResidence(index) {
  if (index === currentResidence) return
  currentResidence = index
  galleryPosition.textContent = (index + 1) + ' / ' + residences.length
  previous.disabled = index === 0
  next.disabled = index === residences.length - 1
}

const unit = (value) => Math.min(1, Math.max(0, value))

function paintScene(scene, top, viewport) {
  const progress = unit((viewport * .6 - top) / viewport)
  scene.style.setProperty('--scene-drift', ((progress - .5) * 12).toFixed(2) + '%')
  scene.style.setProperty('--scene-zoom', (1.02 + (1 - progress) * .075).toFixed(3))
  scene.style.setProperty('--copy-drift', (28 * unit(top / (viewport * .65))).toFixed(1) + 'px')
  if (scene.id === 'finishes') {
    scene.style.setProperty('--finish-blend', unit((viewport * .15 - top) / (viewport * .64)).toFixed(3))
  }
}

function renderScroll() {
  scheduledFrame = 0
  const viewport = window.innerHeight
  const menuHeight = navigation.offsetHeight
  const revealAt = Math.min(112, Math.max(44, hero.offsetHeight * .1))
  const nextSection = sectionLinks.findLast(({ section }) => section.getBoundingClientRect().top <= menuHeight + viewport * .16)
  const index = residences.findLastIndex((residence) => residence.getBoundingClientRect().top <= viewport * .48)
  const visibleScenes = reducedMotion.matches ? [] : scenes.map((scene) => ({ scene, rect: scene.getBoundingClientRect() }))
    .filter(({ rect }) => rect.top < viewport && rect.bottom > 0)

  updateHeader(window.scrollY > revealAt)
  updateCurrentSection(nextSection)
  updateCurrentResidence(Math.max(0, index))
  for (const { scene, rect } of visibleScenes) paintScene(scene, rect.top, viewport)
}

function scheduleScroll() {
  if (!scheduledFrame) scheduledFrame = requestAnimationFrame(renderScroll)
}

function updateMotionPreference() {
  document.documentElement.toggleAttribute('data-scroll-motion', !reducedMotion.matches)
  scheduleScroll()
}

window.addEventListener('scroll', scheduleScroll, { passive: true })
window.addEventListener('resize', scheduleScroll)
window.addEventListener('pageshow', scheduleScroll)
reducedMotion.addEventListener('change', updateMotionPreference)
updateMotionPreference()

const brochure = document.querySelector('#brochure')
let openedFromMenu = false
brochure.addEventListener('click', (event) => {
  if (event.target === brochure) brochure.close()
  else if (event.target.closest('a[href="#enquire"]')) brochure.close('enquire')
})
brochure.addEventListener('close', () => {
  if (openedFromMenu && brochure.returnValue !== 'enquire') menu.focus({ preventScroll: true })
})

document.querySelectorAll('[data-brochure]').forEach((link) => {
  link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || typeof brochure.showModal !== 'function') return
    event.preventDefault()
    openedFromMenu = navMenu.contains(link) && getComputedStyle(menu).display !== 'none'
    brochure.returnValue = ''
    brochure.showModal()
  })
})
