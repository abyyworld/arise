// The pictures of scene.ts for a device that can't paint (no WebGL 2): the same places in a few flat
// shapes, in the colours of the page (styles/scene.css), so the words over them read by day and at
// night. They run on past their own size to both sides.

const FOOT = '<path class="fl-paper" d="M-3000 200v-12q600-9 1100-3t900-2 500 3 700-5 900 6 700-4 1200 4v13z"/>';
const page = (inside: string) => `<svg class="scene-flat" aria-hidden="true" viewBox="0 0 400 200" preserveAspectRatio="xMaxYMax meet">${inside}${FOOT}</svg>`;

export const FLAT: Record<string, string> = {
  list: page(`<path class="fl-light" d="M90-200h250l70 300H160z"/><path class="fl-bar" d="M168-200l70 300M252-200l70 300M-3000 0h6000M-3000-100h6000"/>
    <path class="fl-board" d="M-3000 112h6000v22h-6000z"/><path class="fl-edge" d="M-3000 122h6000v14h-6000z"/>
    <path class="fl-card" d="M196 54l74 2-1 62-75-3zM300 50l78-2 2 68-76 1z"/><path class="fl-next" d="M96 98h80v20H96zM104 80h66v18h-66z"/>`),
  calendar: page(`<path class="fl-far" d="M-3000 66q900-26 1700-8t1100-10 700 6 900-10 1600 14v200h-6000z"/><path class="fl-hill" d="M-3000 128q2300 8 2900-10C80 108 110 18 236 18s170 78 330 96 2400 4 2400 4v90h-6000z"/>
    <path class="fl-road" d="M240 19q-46 24-32 48t70 40 44 95h-66q4-52-32-74t-34-58 40-51z"/>
    <path class="fl-house" d="M142 92h22v18h-22zM300 78h16v14h-16z"/><path class="fl-roof" d="M137 93l16-14 16 14zM296 79l12-11 12 11z"/>
    <path class="fl-now" d="M278 142q12-8 20 0l6 34h-32z"/><circle class="fl-head" cx="288" cy="132" r="7"/>`),
};
