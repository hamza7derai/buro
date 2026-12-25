import { db } from '../firebase';
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';

// Which of the shop's computers this is. Remembered by the browser itself.
const DESK_KEY = 'younasser_desk';
export const DESKS = [1, 2, 3];
export const getDesk = () => Number(localStorage.getItem(DESK_KEY)) || null;
export const saveDesk = n => localStorage.setItem(DESK_KEY, String(n));

const wait = (ms, value) => new Promise(resolve => setTimeout(() => resolve(value), ms));

// Ticket number: desk-day-sequence, such as 1-251226-014. Each desk has its own
// sequence, so it can go on without internet and never meet another desk's.
export async function nextTicketNumber(desk) {
  const d = new Date();
  const two = n => String(n).padStart(2, '0');
  const day = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  const localKey = `younasser_ticket_${desk}`;
  const saved = JSON.parse(localStorage.getItem(localKey) || '{}');
  const last = saved.day === day ? saved.seq : 0;

  let seq = last + 1;
  if (navigator.onLine) {
    const ref = doc(db, 'counters', `tickets-${day}-P${desk}`);
    const fromServer = runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      const next = Math.max(snap.exists() ? snap.data().seq : 0, last) + 1;
      tx.set(ref, { seq: next, updatedAt: serverTimestamp() });
      return next;
    }).catch(err => {
      if (err.code === 'permission-denied') throw err;
      return null; // no real connection: the local sequence goes on
    });
    seq = (await Promise.race([fromServer, wait(2500, null)])) || seq;
  }
  localStorage.setItem(localKey, JSON.stringify({ day, seq }));
  return `${desk}-${two(d.getDate())}${two(d.getMonth() + 1)}${two(d.getFullYear() % 100)}-${String(seq).padStart(3, '0')}`;
}

// Without internet, Firestore keeps the write on this computer and only answers
// once it is sent. Don't make the client wait for that: 'queued' means it is
// safe here and will leave by itself.
export async function commitSale(batch, { onSent, onRefused }) {
  let queued = false;
  const sending = batch.commit();
  sending.then(() => queued && onSent(), err => {
    console.error(err);
    if (queued) onRefused(err);
  });
  const result = await Promise.race([
    sending.then(() => 'saved'),
    wait(navigator.onLine ? 5000 : 300, 'queued'),
  ]);
  queued = result === 'queued';
  return result;
}
