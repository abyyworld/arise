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
  me: page(`<path class="fl-light" d="M120-80h160l60 190H180z"/><path class="fl-bar" d="M200-80l60 190M-3000 14h6000"/><path class="fl-board" d="M-3000 142h6000v60h-6000z"/><path class="fl-skirt" d="M-3000 134h6000v9h-6000z"/>
    <path class="fl-wood" d="M208 40h6v136h-6zM246 40h6v136h-6zM210 50h40v8h-40zM210 68h40v8h-40zM200 106h62v8h-62zM202 110h6v76h-6zM254 110h6v76h-6z"/><path class="fl-cloth" d="M206 96q24-8 50 0v11h-50z"/>
    <path class="fl-dark" d="M304 50h4v124h-4zM290 172h32v6h-32z"/><path class="fl-card" d="M292 26h28l10 30h-48z"/>
    <path class="fl-leaf" d="M150 148q-24-6-20-26 18 4 20 20-6-28 8-38 12 14 0 38 8-16 24-16 0 18-22 22z"/><path class="fl-pot" d="M138 148h30l-5 32h-20z"/>`),
  coach: page(`<path class="fl-light" d="M90-80h190l56 180H150z"/><path class="fl-bar" d="M184-80l58 180M-3000 10h6000"/>
    <path class="fl-wood" d="M236 26h7v90h-7zM284 26h7v90h-7zM238 36h50v9h-50zM238 58h50v9h-50zM238 80h50v9h-50z"/><path class="fl-red" d="M-3000 108h6000v100h-6000z"/><path class="fl-stripe" d="M60 108h8l-30 92H26zM160 108h8l-8 92h-12zM330 108h8l34 92h-12z"/>
    <path class="fl-card" d="M180 134q24 9 48 0-24-9-48 0zM246 166q28 11 56 0-28-11-56 0z"/><path class="fl-blue" d="M190 112h28l-4 20h-20zM256 140h34l-5 24h-24z"/>`),
  settings: page(`<path class="fl-light" d="M130-80h180l70 260H214z"/><path class="fl-bar" d="M220-80l72 260M-3000 72h6000"/><path class="fl-board" d="M14 24h3000v22H14z"/><path class="fl-edge" d="M14 42h3000v5H14z"/>
    <path class="fl-key" d="M150 52a13 13 0 1 0 .1 0zm0 7a6 6 0 1 1-.1 0zM147 76h6v44h-6zM153 106h9v5h-9zM153 114h7v5h-7z"/><path class="fl-strap" d="M240 36l-22 56M240 36l22 56"/><path class="fl-cloth" d="M212 90h56q8 34 4 44h-64q-4-10 4-44z"/><path class="fl-red" d="M328 58h12l5 14-9 62h-4l-9-62z"/><path class="fl-strap" d="M334 58V40q0-9-9-9t-8 8"/>`),
};
