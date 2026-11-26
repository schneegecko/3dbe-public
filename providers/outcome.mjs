// Typed outcomes of a paid call (fork file, D120, ADR 0018 R3). An adapter ends its one paid request in one of three ways and the
// helper never reads a message text or an HTTP number to decide what happened:
//   return accepted(id, via)        the provider named a job
//   throw new Refused(reason)       the provider's answer was a definitive refusal (the conditions are listed per adapter in ADR 0018)
//   anything else                   after the guard `on.paid()` let the request go: ambiguous (it may have reached the provider)
// Before the guard every error means "not sent".

/** A definitive refusal of the paid request: nothing was accepted, nothing is charged. Thrown only from the paid call of an adapter. */
export class Refused extends Error {
  constructor(reason, o = {}) { super(String(reason || 'The provider refused the request.')); this.name = 'Refused'; this.code = o.code == null ? null : String(o.code); }
}
/** The provider accepted the job. */
export const accepted = (id, via, more = {}) => ({ outcome: 'accepted', id: String(id), via, ...more });
/** What an adapter gets as `on` when it is called outside a send (a test of the adapter alone): the guard lets everything pass. */
/** The signal of a paid request: the guard's (it ends at the attempt's deadline) together with the adapter's own limit for one request. */
export const paidSignal = (guardSignal, ms) => (guardSignal && typeof guardSignal.aborted === 'boolean' ? AbortSignal.any([guardSignal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms));
export const freeOn = (on = {}) => ({ status: () => {}, log: () => {}, paid: async () => {}, ...on });
