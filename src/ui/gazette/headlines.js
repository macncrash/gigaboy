// Tomorrow's front page: a headline, a deck and a short story generated from
// what actually happened on the shift (the session result plus the UI's own
// chronicle of bus events: windows broken, hits by kind, trains ...).
import { money, streetName } from './paper.js';

const WORDS = ['NO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE'];
const words = (n) => (n >= 0 && n < WORDS.length ? WORDS[n] : String(n));
const lower = (s) => String(s).toLowerCase();
const plural = (n, one, many = `${one}S`) => (n === 1 ? one : many);

const HAZARD_NOUN = {
  prius: 'a silent Prius', sedan: 'a swerving sedan', slowcar: 'a slow car', amazon: 'a parcel van', minivan: 'a minivan',
  cybertruck: 'a cyber-pickup', train: 'a freight train', roomba: 'a runaway roomba', servebot: 'a delivery robot',
  drone: 'a delivery drone', karen: 'an irate neighbour', package: 'a dropped package', ring: 'a doorbell camera', pothole: 'a pothole',
};

/** Strip emoji / pictographs from text coming out of data tables. */
export const clean = (s) => String(s ?? '').replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').replace(/\s{2,}/g, ' ').trim();

/**
 * @param {object} o
 *   result            Session result (success, delivered, target, perfect, missed, net, ...)
 *   level             the level played ({ name, item, target, timeLimit, preset })
 *   vehicle           { driver, vehicle }
 *   chronicle         { windows, hits: {kind: n}, knockdowns, fatalKind, mailbox, trains }
 *   campaignComplete
 * @returns {{ kicker, headline, deck, story, tone: 'win'|'fail'|'mixed' }}
 */
export function frontPage({ result: r, level = {}, vehicle = {}, chronicle: c = {}, campaignComplete = false }) {
  const street = streetName(level.name || 'the route');
  const STREET = street.toUpperCase();
  const item = clean(level.item || 'orders');
  const ITEM = item.toUpperCase();
  const n = r.delivered | 0;
  const target = r.target ?? level.target ?? n;
  const windows = c.windows | 0;
  const hits = Object.values(c.hits || {}).reduce((a, b) => a + b, 0);
  const courier = vehicle.driver ? `${vehicle.driver}` : 'The courier';
  const net = +r.net || 0;
  let kicker;
  let headline;
  let deck;
  let tone = r.success ? 'win' : 'fail';

  if (r.success) {
    kicker = campaignComplete ? 'Route complete' : `${street} · Final`;
    if (campaignComplete) headline = 'LOCAL COURIER CONQUERS ALL SIX STREETS';
    else if (windows >= 2) headline = `COURIER DELIVERS ${n}, BREAKS ${words(windows)} WINDOWS`;
    else if (windows === 1) headline = `COURIER DELIVERS ${n}; ONE WINDOW DOESN'T MAKE IT`;
    else if (!r.missed && n > 0 && r.perfect >= n) headline = `FLAWLESS: ${n} ${ITEM} DELIVERED, NOT ONE MISSED`;
    else if ((r.bestCombo | 0) >= 10) headline = `${r.bestCombo} IN A ROW! ${STREET} STUNNED BY COURIER'S STREAK`;
    else if (net < 0) headline = `COURIER FINISHES ROUTE — AND OWES THE APP ${money(-net)}`;
    else if (hits >= 3) headline = `BRUISED BUT PAID: COURIER SURVIVES ${words(hits)} RUN-INS, DELIVERS ${n}`;
    else if ((r.nearMisses | 0) >= 5) headline = `DAREDEVIL COURIER THREADS TRAFFIC, DELIVERS ${n}`;
    else headline = `COURIER DELIVERS ${n} ${ITEM} TO ${STREET}`;
    if (net < 0 && !/OWES/.test(headline)) tone = 'mixed';
    deck = `${n} of ${target} ${lower(item)} reached their porches${r.missed ? `, ${r.missed} slipped past` : ''}. Takings after fees: ${money(net)}.`;
  } else {
    kicker = 'Extra! Extra!';
    if (r.endReason === 'fatal') {
      const k = c.fatalKind;
      if (k === 'train') headline = `TRAIN 1, COURIER 0: SHIFT ENDS AT THE CROSSING`;
      else if (k === 'cybertruck') headline = `CYBER-PICKUP TOTALS COURIER ON ${STREET}`;
      else headline = `SHIFT ENDS IN WRECKAGE ON ${STREET}`;
      deck = `${clean(r.endLabel || 'Wrecked')}. ${n} of ${target} ${lower(item)} made it before the crash.`;
    } else if (r.endReason === 'stars') {
      headline = 'RATING HITS ZERO; APP DEACTIVATES LOCAL COURIER';
      deck = `Customers on ${street} were not impressed: ${n} of ${target} delivered${windows ? `, ${words(windows).toLowerCase()} ${windows === 1 ? 'window' : 'windows'} broken` : ''}.`;
    } else if (n === 0) {
      headline = `NOT ONE ORDER: ${STREET} GOES HUNGRY`;
      deck = `The clock ran out with all ${target} ${lower(item)} still in the bag.`;
    } else {
      const left = Math.max(0, target - n);
      headline = `TIME RUNS OUT WITH ${words(left)} ${plural(left, 'ORDER')} STILL ON THE BIKE`;
      deck = `${n} of ${target} ${lower(item)} delivered on ${street} before the shift ended.`;
    }
  }

  // The story: two or three plain sentences in the paper's voice.
  const s = [];
  s.push(`${street.toUpperCase()} — ${courier}, riding a ${lower(vehicle.vehicle || 'bike')}, clocked ${r.success ? 'out' : 'off'} with ${n} ${n === 1 ? 'delivery' : 'deliveries'} and ${money(net)} in takings.`);
  if (r.perfect) s.push(`${r.perfect} landed square on the mat${c.mailbox ? `, ${c.mailbox} in the mailbox` : ''}${(r.bestCombo | 0) >= 2 ? `, with a best run of ${r.bestCombo} in a row` : ''}.`);
  const worst = Object.entries(c.hits || {}).sort((a, b) => b[1] - a[1])[0];
  if (worst && HAZARD_NOUN[worst[0]]) s.push(`Witnesses report ${worst[1] > 1 ? `${worst[1]} run-ins with ${HAZARD_NOUN[worst[0]].replace(/^an? /, '')}s` : `a run-in with ${HAZARD_NOUN[worst[0]]}`}.`);
  else if ((r.nearMisses | 0) > 0) s.push(`Neighbours counted ${r.nearMisses} close ${r.nearMisses === 1 ? 'call' : 'calls'} with traffic.`);
  if (windows) s.push(`The glazier has been called to ${words(windows).toLowerCase()} ${windows === 1 ? 'address' : 'addresses'}.`);
  if (!r.success && r.endReason === 'time') s.push('The app has issued a stern notification.');

  return { kicker, headline, deck, story: s.join(' '), tone };
}
