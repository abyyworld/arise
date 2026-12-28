// The table on Today for a device that can't paint (no WebGL 2): the same window and table in a few
// flat shapes. It says less than the painting (the list under it says it all), but it looks like
// the same place. Its night colours are in styles/table.css.

export const plainPicture = (): string => `<svg class="table-plain" aria-hidden="true" viewBox="0 0 39 84" preserveAspectRatio="xMaxYMax meet">
  <path class="tp-sky" d="M-140-90h280v150h-280z"/><path class="tp-cloud" d="M4 33a4 4 0 0 1 7-3 5 5 0 0 1 9 0 4 4 0 0 1 7 3z"/>
  <path class="tp-far" d="M-140 46q70-9 140-4 14-8 28-1 30-5 112 6v13h-280z"/><path class="tp-hill" d="M-140 53q140-4 158-6 20-4 122 5v8h-280z"/>
  <path class="tp-cloth" d="M-140 57h280v40h-280z"/><path class="tp-stripe" d="M9 57h1.200L4 84l-3 13h-3L1.500 84zM29 57h1.200L38 84l4 13h-3.200L35.400 84z"/>
  <path class="tp-jug" d="M4 53q2-3 1.200-6h4.600q-.8 3 1.200 6 1 5-1.600 7H5.600Q3 58 4 53z"/>
  <path class="tp-box" d="M8 61l12-1.600 5 2.600v8.600l-13 2L8 69z"/><path class="tp-line" d="M8 61l4 2.800 13-1.800M12 63.800v8.800"/>
</svg>`;
