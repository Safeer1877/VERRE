const enquiry = document.querySelector('#enquiry-form')
const steps = [...enquiry.querySelectorAll('[data-enquiry-step]')]
const markers = [...enquiry.querySelectorAll('.enquiry-progress li')]
const back = document.querySelector('#enquiry-back')
const advance = document.querySelector('#enquiry-continue')
const status = document.querySelector('#enquiry-status')
const phoneOptional = document.querySelector('#phone-optional')
const brochure = document.querySelector('#brochure')
const fields = enquiry.elements
let stage = 0

function syncContactMethod() {
  const byPhone = fields.channel.value === 'Phone'
  fields.phone.required = byPhone
  phoneOptional.hidden = byPhone
}

function showStage(index, focus = true) {
  stage = index
  steps.forEach((step, position) => {
    step.hidden = step.disabled = position !== stage
  })
  markers.forEach((marker, position) => {
    if (position === stage) marker.setAttribute('aria-current', 'step')
    else marker.removeAttribute('aria-current')
  })
  back.hidden = stage === 0
  advance.firstChild.nodeValue = stage === steps.length - 1 ? 'Download enquiry draft ' : 'Continue '
  status.textContent = ''
  if (focus) steps[stage].querySelector('input, select').focus()
}

function downloadDraft() {
  const draft = [
    'VERRE residence enquiry',
    '',
    'Name: ' + fields.name.value.trim(),
    'Email: ' + fields.email.value.trim(),
    'Preferred contact: ' + fields.channel.value,
    'Phone: ' + fields.phone.value.trim(),
    'Enquiry type: ' + fields.purpose.value,
    'Residence: ' + fields.residence.value,
    '',
    fields.message.value.trim(),
  ].join('\n')
  const url = URL.createObjectURL(new Blob([draft], { type: 'text/plain;charset=utf-8' }))
  const download = document.createElement('a')
  download.href = url
  download.download = 'verre-enquiry.txt'
  document.body.append(download)
  download.click()
  download.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  status.textContent = 'Enquiry draft download started.'
}

enquiry.hidden = false
showStage(0, false)
syncContactMethod()
fields.channel.addEventListener('change', syncContactMethod)
back.addEventListener('click', () => showStage(stage - 1))
enquiry.addEventListener('submit', (event) => {
  event.preventDefault()
  if (stage < steps.length - 1) showStage(stage + 1)
  else downloadDraft()
})

document.querySelectorAll('[data-residence]').forEach((link) => {
  link.addEventListener('click', () => {
    fields.residence.value = link.dataset.residence
    fields.purpose.value = 'Residence details'
  })
})

document.querySelectorAll('[data-viewing]').forEach((link) => {
  link.addEventListener('click', () => {
    fields.purpose.value = 'Viewing request'
    if (brochure.open) brochure.close('viewing')
  })
})
