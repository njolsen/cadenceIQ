// The trainer's spin-down calibration in words (CIQ-202): the steps it goes through, which one is
// on now, and what to tell the rider. Pure; the steps come from services/bluetooth.js onCalibration.

export const CALIBRATION_STEPS = [
  { key: 'speed up', label: 'Pedal up to speed' },
  { key: 'stop pedaling', label: 'Stop pedaling and let it spin down' },
  { key: 'done', label: 'Calibrated' },
]

// Which step is on (0-based), or -1 when none has started.
export const calibrationStep = c => CALIBRATION_STEPS.findIndex(s => s.key === c?.step)

// What to say now. speed(kmh) → the number in the profile's units, unit = its label.
export function calibrationText(c, speed, unit) {
  const step = c?.step
  if (step === 'requested') return 'Your trainer asks to be calibrated. It takes about a minute: pedal up to speed, then stop pedaling.'
  if (step === 'starting') return 'Asking the trainer…'
  if (step === 'speed up') {
    return c.lowKmh != null
      ? `Pedal up to ${speed(c.lowKmh)}–${speed(c.highKmh)} ${unit} and hold it until the trainer says to stop.`
      : 'Pedal up to speed and hold it until the trainer says to stop.'
  }
  if (step === 'stop pedaling') return 'Stop pedaling now and let the flywheel spin down. Keep your feet still.'
  if (step === 'done') return 'Calibrated. The trainer\'s power is set from this spin-down.'
  if (step === 'failed') {
    if (c.reason === 'not supported') return 'This trainer doesn\'t calibrate over Bluetooth. Use its own app to do a spin-down.'
    if (c.reason === 'not permitted') return 'Another app has the trainer. Close it, then try again.'
    return 'The spin-down didn\'t work. Pedal steadily up to speed, then stop completely, and try again.'
  }
  return 'A spin-down keeps the trainer\'s power accurate. Do one after about 10 minutes of riding, once it\'s warm, or when the trainer asks.'
}

// Is a spin-down under way (nothing else is sent to the trainer meanwhile)?
export const calibrating = c => ['starting', 'speed up', 'stop pedaling'].includes(c?.step)
