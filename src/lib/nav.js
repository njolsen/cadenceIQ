// The nav logo takes the rider to their Overview (CIQ-187). It is a link to /athlete; when the
// Athlete page is already open it also fires GO_OVERVIEW, which switches the page back to the
// Overview tab and today's date.
export const HOME_PATH = '/athlete'
export const GO_OVERVIEW = 'ciq:go-overview'
export const HOME_LABEL = 'CadenceIQ, go to your Overview'

export function goOverview() {
  window.dispatchEvent(new Event(GO_OVERVIEW))
}
