// Meals on Today: what was eaten today, written in the box on Today ("had porridge for
// breakfast"), with a rough guess of calories and protein from the food table on this device
// (lib/food.ts, lib/meals.ts) and the day's total. Read from the life log by life/meals.ts.

import { mealEvent, MEAL_NAMES, totalText } from './lib/meals';
import { guessText } from './lib/food';
import * as MEALS from './life/meals';
import { hasLifeStore, lifeStore } from './life/store-port';
import { esc, icon, toast } from './ui.js';

const $ = (sel) => globalThis.document?.querySelector(sel) ?? null;
const timeOf = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const EMPTY = '<div id="mealsCard"></div>';

export function mealsCard() {
  if (!hasLifeStore()) return EMPTY;
  const week = MEALS.peekMeals();
  const today = MEALS.todaysMeals();
  // Nobody who never wrote a meal down sees an empty card.
  if (!week?.length) return EMPTY;
  const total = totalText(today);
  const unsure = [...new Set(today.flatMap((m) => (m.known ? m.unsure : [m.food])))];
  return `<div id="mealsCard"><section class="panel meals">
    <div class="panel-title">${icon('flame')}<span>Meals today</span></div>
    ${
      today.length
        ? `<ul class="qlist meal-list">${today
            .map(
              (m) => `<li class="qrow">
          <span class="qbody"><span class="qtitle">${esc(`${MEAL_NAMES[m.meal]}: ${m.food}`)}</span>
          <span class="qmeta">${esc([timeOf(m.at), m.known ? guessText(m) : 'No guess: Arise doesn\'t know this one'].join(' · '))}</span></span>
          <button class="icon-btn small" data-act="meal-del" data-id="${esc(m.id)}" aria-label="Take ${esc(m.food)} off">${icon('close')}</button>
        </li>`,
            )
            .join('')}</ul>
      ${total ? `<p class="meal-total"><b>In all:</b> ${esc(total)}.</p>` : ''}
      ${unsure.length ? `<p class="muted small">Not counted, as Arise isn't sure what it is: ${esc(unsure.join(', '))}.</p>` : ''}`
        : '<p class="muted small">Nothing written yet today. Write "had porridge for breakfast" in the box above.</p>'
    }
    <p class="muted small">Rough guesses from a food table on this device. Nothing is sent anywhere.</p>
  </section></div>`;
}

export function repaintMeals() {
  const el = $('#mealsCard');
  if (el) el.outerHTML = mealsCard();
}

let hooked = false;
export function initMealsUI() {
  if (hooked) return;
  hooked = true;
  MEALS.onMeals(repaintMeals);
}

// Saves a meal from the box (lib/capture.ts's meal) to the life log. Its id, or '' when it
// couldn't be saved.
export async function saveMeal(c, now = Date.now()) {
  if (!hasLifeStore()) {
    toast('Meals go in the life log, which this version of Arise does not have.');
    return '';
  }
  const event = mealEvent({ food: c.food || c.text, meal: c.meal, at: c.at || now, ...(c.guess ? { guess: c.guess } : {}) });
  const n = await (await lifeStore()).addEvents([event]);
  if (!(n > 0)) return '';
  await MEALS.refreshMeals();
  return event.id;
}

export async function removeMeal(id) {
  await (await lifeStore()).removeIds?.([id]);
  await MEALS.refreshMeals();
}

// True when it was one of these.
export function handleAction(act, el) {
  if (act !== 'meal-del') return false;
  const id = el?.dataset?.id;
  const m = MEALS.todaysMeals().find((x) => x.id === id);
  if (!m) return true;
  void removeMeal(id).then(
    () =>
      toast('Taken off.', () =>
        void lifeStore()
          // (A new id: the old one is gone from every device.)
          .then((L) => L.addEvents([mealEvent({ food: m.food, meal: m.meal, at: m.at })]))
          .then(() => MEALS.refreshMeals()),
      ),
    () => toast("That couldn't be taken off."),
  );
  return true;
}
